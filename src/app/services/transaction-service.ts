import { inject, Injectable } from '@angular/core';
import {
  collection,
  count,
  deleteDoc,
  deleteField,
  doc,
  getAggregate,
  getDocs,
  getDoc,
  increment,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  sum,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type WriteBatch,
} from 'firebase/firestore/lite';
import { injectQuery } from '@tanstack/angular-query-experimental';
import { Transaction } from '../models/transaction.model';
import { db } from '../firebase.config';
import { CATEGORY_NAMES } from './expense-state.service';
import { linkedTotalsDelta } from './linked-totals';
import { AuthService } from './auth.service';
import { BudgetSettingsService } from './budget-settings.service';
import { SyncMarkerService } from './sync-marker.service';

export interface TransactionPage {
  items: Transaction[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

/** One row of a server-side total: e.g. all Utilities with subCategoryId 12. */
export interface CategoryStatGroup {
  category: string;
  subCategoryId?: number;
}

export interface CategoryStat {
  count: number;
  sum: number;
}

/** 'Utilities' or 'Utilities:12'. */
export function categoryStatKey(group: CategoryStatGroup): string {
  return group.subCategoryId == null ? group.category : `${group.category}:${group.subCategoryId}`;
}

// Keys start with 'expenses' so the existing ['expenses'] invalidation after saves refreshes them.
export const monthTransactionsKey = (monthName: string) => ['expenses', 'month-tx', monthName];
export const tripTransactionsKey = (adjustmentId: string) => ['expenses', 'trip-tx', adjustmentId];

/** Applies a linked adjustment's change, from `linkedTotalsDelta`, as increments in the batch. */
function updateLinkedTotals(
  batch: WriteBatch,
  adjustmentId: string,
  delta: Record<string, number>,
): void {
  if (!Object.keys(delta).length) return;
  batch.update(
    doc(db, 'adjustments', adjustmentId),
    Object.fromEntries(Object.entries(delta).map(([key, value]) => [key, increment(value)])),
  );
}

function timestampOf(value: string | undefined): number {
  const timestamp = value ? new Date(value).getTime() : 0;
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

/** Sort comparator: newest date first, then newest createdAt. */
export function compareNewestFirst(a: Transaction, b: Transaction): number {
  const dateDifference = new Date(b.date).getTime() - new Date(a.date).getTime();
  return dateDifference || timestampOf(b.createdAt) - timestampOf(a.createdAt);
}

/** Sort comparator: most recently added first, then newest date. */
export function compareNewestAddedFirst(a: Transaction, b: Transaction): number {
  const addedDifference = timestampOf(b.createdAt) - timestampOf(a.createdAt);
  return addedDifference || new Date(b.date).getTime() - new Date(a.date).getTime();
}

/** How a transaction list is ordered: by when it was added, or by its own date. */
export type TransactionOrder = 'added' | 'date';

// Kiosk users add pending items from other devices without bumping the sync marker,
// so the pending list goes stale sooner than the rest.
export const PENDING_STALE_TIME = 1000 * 60 * 5;

export interface NewTransactionInput {
  date: string; // 'YYYY-MM-DD'
  description: string;
  category: string;
  subCategoryId?: number;
  subCategory?: string;
  comment?: string;
  amount: number;
  adjustmentId?: string; // Optional: ID of the associated adjustment, if any
  // Optional split metadata
  isSplit?: boolean;
  paidBy?: 'me' | number;
  splitBy?: number[];
  splitType?: 'split' | 'custom';
  totalAmount?: number;
  customSplitAmounts?: Partial<Record<'me' | number, number>>;
}

/**
 * Requests the admin sends to the kiosk to fill in. They live in `adjustments-temp`:
 * - `awaiting-kiosk`: sent by the admin (`sourceRole: 'admin'`), shown on the kiosk's Requests tab.
 * - `answered`: filled in by the kiosk, now a normal kiosk item (`sourceRole: 'kiosk'`).
 * - `declined`: the kiosk couldn't fill it (`sourceRole: 'admin'`, reason in `requestNote`).
 */
export type KioskRequestStatus = 'awaiting-kiosk' | 'answered' | 'declined';

export const KIOSK_REQUEST_NOTE_MAX = 120;

export interface PendingTransaction extends NewTransactionInput {
  id: string;
  createdAt: string;
  createdByUid?: string;
  sourceRole: 'kiosk' | 'admin';
  status: 'pending';
  requestStatus?: KioskRequestStatus;
  requestNote?: string;
  requestedByUid?: string;
  respondedAt?: string;
  /** Only on a transaction moved here after someone settled its split: who has settled. */
  splitPaidPersonIds?: number[];
}

/** What the kiosk can change before sending a request back. */
export type KioskRequestAnswer = Pick<
  NewTransactionInput,
  'date' | 'description' | 'category' | 'subCategoryId' | 'subCategory' | 'comment' | 'amount'
>;

/**
 * Fields written when the kiosk sends a request back. It becomes a normal kiosk item
 * (default kiosk split on review), so any split or trip data left over is cleared.
 */
export function kioskAnswerFields(
  answer: KioskRequestAnswer,
  kioskUid: string,
  now: string,
): { set: Record<string, unknown>; clear: string[] } {
  const set: Record<string, unknown> = {
    date: answer.date,
    description: answer.description.trim(),
    category: answer.category,
    amount: answer.amount,
    totalAmount: answer.amount,
    isSplit: false,
    splitBy: [],
    sourceRole: 'kiosk',
    requestStatus: 'answered',
    createdByUid: kioskUid,
    respondedAt: now,
  };
  const clear = ['paidBy', 'splitType', 'customSplitAmounts', 'adjustmentId', 'requestNote'];

  const optional = {
    subCategoryId: answer.subCategoryId ?? undefined,
    subCategory: answer.subCategory || undefined,
    comment: answer.comment?.trim() || undefined,
  };
  for (const [field, value] of Object.entries(optional)) {
    if (value === undefined) clear.push(field);
    else set[field] = value;
  }

  return { set, clear };
}

function isNotFound(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'not-found';
}

/** Full bill for a split, otherwise the amount itself. */
export function getTransactionTotalAmount(
  input: Pick<NewTransactionInput, 'amount' | 'totalAmount' | 'isSplit'>,
): number {
  const amount = Number(input.amount) || 0;
  const totalAmount = Number(input.totalAmount);

  return input.isSplit && Number.isFinite(totalAmount) && totalAmount > 0 ? totalAmount : amount;
}

export const getPendingTransactionTotalAmount = getTransactionTotalAmount;

const SPLIT_FIELDS = [
  'paidBy',
  'splitBy',
  'splitType',
  'totalAmount',
  'customSplitAmounts',
  'splitPaidPersonIds',
] as const;

/**
 * Split fields to write when a transaction is edited.
 * `input.isSplit` undefined means "leave split data alone" (used when the split is locked).
 */
export function splitUpdateFields(
  oldTx: Pick<Transaction, 'isSplit' | 'splitPaidPersonIds'>,
  input: NewTransactionInput,
): { set: Record<string, unknown>; clear: string[] } {
  if (input.isSplit === true) {
    const splitType = input.splitType ?? 'split';
    const set: Record<string, unknown> = {
      isSplit: true,
      paidBy: input.paidBy ?? 'me',
      splitBy: input.splitBy ?? [],
      splitType,
      totalAmount: input.totalAmount ?? input.amount,
    };
    if (!oldTx.isSplit) {
      set['splitPaidPersonIds'] = [];
    }
    if (splitType === 'custom') {
      set['customSplitAmounts'] = input.customSplitAmounts ?? {};
      return { set, clear: [] };
    }
    return { set, clear: ['customSplitAmounts'] };
  }

  if (input.isSplit === false && oldTx.isSplit) {
    return { set: { isSplit: false }, clear: [...SPLIT_FIELDS] };
  }

  return { set: {}, clear: [] };
}

export function comparePendingTransactionsByDate(
  left: Pick<PendingTransaction, 'date' | 'id'>,
  right: Pick<PendingTransaction, 'date' | 'id'>,
): number {
  const leftTime = Date.parse(`${left.date}T00:00:00`);
  const rightTime = Date.parse(`${right.date}T00:00:00`);

  if (Number.isNaN(leftTime)) {
    return Number.isNaN(rightTime) ? left.id.localeCompare(right.id) : 1;
  }
  if (Number.isNaN(rightTime)) {
    return -1;
  }

  return leftTime - rightTime || left.id.localeCompare(right.id);
}

/**
 * What the kiosk sent that is still waiting for the admin: newest date first, then the one sent
 * last. Includes requests the kiosk filled in and sent back.
 */
export function selectKioskSubmissions(items: readonly PendingTransaction[]): PendingTransaction[] {
  return items
    .filter((item) => item.sourceRole === 'kiosk')
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        timestampOf(b.respondedAt ?? b.createdAt) - timestampOf(a.respondedAt ?? a.createdAt),
    );
}

export const DEFAULT_PENDING_SPLIT_PAID_BY = 1 as const;
export const DEFAULT_PENDING_SPLIT_WITH = [1] as const;

export function resolvePendingCategoryOptions(
  input: Partial<Pick<NewTransactionInput, 'category' | 'adjustmentId'>> = {},
): string[] {
  const hasLinkedAdjustment = Boolean(input.adjustmentId);
  const category = input.category ?? '';

  const tripCategories = [
    'Plane Tickets',
    'Accommodation',
    'Food',
    'Transportation',
    'Gifts',
    'Activities',
    'Attractions',
    'Splurge',
    'Miscellaneous',
  ];

  const standardCategories = [
    'Supermarket',
    'Medical',
    'Personal',
    'EatingOut',
    'Utilities',
    'Takeaway',
    'Tickets',
    'Gaming',
    'Cats',
    'Travel',
    'Subscriptions',
    'Gym',
    'Food',
  ];

  if (hasLinkedAdjustment) {
    return tripCategories.includes(category) ? tripCategories : tripCategories;
  }

  return standardCategories.includes(category)
    ? [...new Set([category, ...standardCategories])]
    : standardCategories;
}

export function normalizePendingSplitOverride<T extends Partial<NewTransactionInput>>(
  input: T,
): T & {
  isSplit: boolean;
  paidBy: 'me' | number;
  splitBy: number[];
  splitType: 'split' | 'custom';
  customSplitAmounts?: Partial<Record<'me' | number, number>>;
} {
  return {
    ...input,
    isSplit: true,
    paidBy: DEFAULT_PENDING_SPLIT_PAID_BY,
    splitBy: [...DEFAULT_PENDING_SPLIT_WITH],
    splitType: 'split',
    customSplitAmounts: undefined,
  };
}

/**
 * Kiosk entries get the default split on accept only when the reviewer
 * didn't make a split choice; otherwise the reviewer's split is kept.
 */
export function resolvePendingAcceptSplit<T extends Partial<NewTransactionInput>>(
  sourceRole: PendingTransaction['sourceRole'],
  input: T,
  overrides?: Partial<NewTransactionInput>,
): T {
  const reviewerChoseSplit = overrides?.isSplit !== undefined;
  return sourceRole === 'kiosk' && !reviewerChoseSplit
    ? normalizePendingSplitOverride(input)
    : input;
}

export function normalizePendingForReview(input: PendingTransaction): PendingTransaction {
  return input.sourceRole === 'kiosk'
    ? (normalizePendingSplitOverride(input) as PendingTransaction)
    : input;
}

const PAGE_SIZE = 10;

const REQUEST_STATUSES: readonly KioskRequestStatus[] = ['awaiting-kiosk', 'answered', 'declined'];

function toPendingTransaction(docSnap: QueryDocumentSnapshot<DocumentData>): PendingTransaction {
  const data = docSnap.data();
  const sourceRole = data['sourceRole'] === 'admin' ? 'admin' : 'kiosk';
  const requestStatus = REQUEST_STATUSES.find((status) => status === data['requestStatus']);
  const base: PendingTransaction = {
    id: docSnap.id,
    date: data['date'] as string,
    description: data['description'] as string,
    category: data['category'] as string,
    subCategoryId: data['subCategoryId'] != null ? Number(data['subCategoryId']) : undefined,
    subCategory: (data['subCategory'] as string | undefined) ?? undefined,
    comment: normalizeComment(data['comment']),
    amount: Number(data['amount']) || 0,
    adjustmentId: (data['adjustmentId'] as string | undefined) ?? undefined,
    isSplit: Boolean(data['isSplit']),
    paidBy: data['paidBy'] as 'me' | number | undefined,
    splitBy: (data['splitBy'] as number[]) ?? [],
    splitType: (data['splitType'] as 'split' | 'custom') ?? 'split',
    totalAmount: Number(data['totalAmount']) || 0,
    customSplitAmounts:
      (data['customSplitAmounts'] as Partial<Record<'me' | number, number>> | undefined) ??
      undefined,
    createdAt: (data['createdAt'] as string) ?? new Date().toISOString(),
    createdByUid: (data['createdByUid'] as string | undefined) ?? undefined,
    sourceRole,
    status: (data['status'] as 'pending') ?? 'pending',
    requestStatus,
    requestNote: (data['requestNote'] as string | undefined) ?? undefined,
    requestedByUid: (data['requestedByUid'] as string | undefined) ?? undefined,
    respondedAt: (data['respondedAt'] as string | undefined) ?? undefined,
    splitPaidPersonIds: (data['splitPaidPersonIds'] as number[] | undefined) ?? undefined,
  };

  return normalizePendingForReview(base);
}

function stripUndefinedFields<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, entryValue]) => entryValue !== undefined),
  ) as T;
}

function normalizeComment(value: unknown): string | undefined {
  const comment = typeof value === 'string' ? value.trim() : '';
  return comment || undefined;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function monthNameFromDateString(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  return `${MONTH_NAMES[parsed.getMonth()]} ${parsed.getFullYear()}`;
}

@Injectable({
  providedIn: 'root',
})
export class TransactionService {
  private readonly authService = inject(AuthService);
  private readonly budgetSettingsService = inject(BudgetSettingsService);
  private readonly acceptingPendingIds = new Set<string>();
  private readonly syncMarker = inject(SyncMarkerService);

  /**
   * Every transaction in the given month ('November 2026'), trip ones included.
   * Shared by several screens through monthTransactionsKey; callers filter what they need.
   */
  async fetchMonthTransactions(monthName: string): Promise<Transaction[]> {
    const snapshot = await getDocs(
      query(collection(db, 'transactions'), where('monthName', '==', monthName)),
    );

    return snapshot.docs.map((document) => this.mapTransaction(document.data(), document.id));
  }

  /** Every transaction linked to a trip. */
  async fetchTripTransactions(adjustmentId: string): Promise<Transaction[]> {
    const snapshot = await getDocs(
      query(collection(db, 'transactions'), where('adjustmentId', '==', adjustmentId)),
    );

    return snapshot.docs.map((document) => this.mapTransaction(document.data(), document.id));
  }

  /**
   * Count and total amount per group, calculated by Firestore.
   * Costs about 1 read per group instead of 1 read per transaction.
   */
  async fetchCategoryStats(groups: CategoryStatGroup[]): Promise<Record<string, CategoryStat>> {
    const transactionsRef = collection(db, 'transactions');
    const entries = await Promise.all(
      groups.map(async (group) => {
        const filters = [where('category', '==', group.category)];
        if (group.subCategoryId != null) {
          filters.push(where('subCategoryId', '==', group.subCategoryId));
        }
        const snapshot = await getAggregate(query(transactionsRef, ...filters), {
          count: count(),
          sum: sum('amount'),
        });
        const data = snapshot.data();
        const stat: CategoryStat = { count: data.count, sum: Number(data.sum) || 0 };
        return [categoryStatKey(group), stat] as const;
      }),
    );
    return Object.fromEntries(entries);
  }

  async fetchPageByCategory(
    category: string,
    cursor: QueryDocumentSnapshot<DocumentData> | null,
    sortByAmount = false,
    subCategoryId?: number | null,
  ): Promise<TransactionPage> {
    const filters = [where('category', '==', category)];
    if (subCategoryId != null && subCategoryId !== 0) {
      filters.push(where('subCategoryId', '==', subCategoryId));
    }

    return this.fetchPagedTransactions(filters, cursor, sortByAmount);
  }

  async fetchPageByDescription(
    description: string,
    cursor: QueryDocumentSnapshot<DocumentData> | null,
    sortByAmount = false,
  ): Promise<TransactionPage> {
    return this.fetchPagedTransactions(
      [where('description', '==', description)],
      cursor,
      sortByAmount,
    );
  }

  private async fetchPagedTransactions(
    filters: QueryConstraint[],
    cursor: QueryDocumentSnapshot<DocumentData> | null,
    sortByAmount = false,
  ): Promise<TransactionPage> {
    const transactionsRef = collection(db, 'transactions');
    const constraints: QueryConstraint[] = [
      ...filters,
      ...(sortByAmount
        ? [orderBy('amount', 'desc'), orderBy('date', 'desc')]
        : [orderBy('date', 'desc')]),
      limit(PAGE_SIZE + 1),
    ];

    if (cursor) {
      constraints.push(startAfter(cursor));
    }

    const snapshot = await getDocs(query(transactionsRef, ...constraints));
    const hasMore = snapshot.docs.length > PAGE_SIZE;
    const docs = snapshot.docs.slice(0, PAGE_SIZE);

    return {
      items: docs.map((doc) => {
        const data = doc.data();
        const tx: Transaction = {
          id: doc.id,
          monthName: data['monthName'],
          date: data['date'],
          description: data['description'],
          amount: Number(data['amount']) || 0,
          category: data['category'],
          subCategoryId: data['subCategoryId'] != null ? Number(data['subCategoryId']) : undefined,
          subCategory: (data['subCategory'] as string | undefined) ?? undefined,
          comment: normalizeComment(data['comment']),
          createdAt: data['createdAt'],
          adjustmentId: data['adjustmentId'] ?? undefined,
        };
        if (data['isSplit']) {
          tx.isSplit = true;
          tx.paidBy = data['paidBy'] as 'me' | number;
          tx.splitBy = (data['splitBy'] as number[]) ?? [];
          tx.splitType = (data['splitType'] as 'split' | 'custom') ?? 'split';
          tx.totalAmount = Number(data['totalAmount']) || 0;
          tx.customSplitAmounts =
            (data['customSplitAmounts'] as Partial<Record<'me' | number, number>> | undefined) ??
            undefined;
          tx.splitPaidPersonIds = (data['splitPaidPersonIds'] as number[]) ?? [];
        }
        return tx;
      }),
      lastDoc: docs.length ? docs[docs.length - 1] : null,
      hasMore,
    };
  }

  private mapTransaction(data: DocumentData, id: string): Transaction {
    const tx: Transaction = {
      id,
      monthName: data['monthName'] as string,
      date: data['date'] as string,
      description: data['description'] as string,
      amount: Number(data['amount']) || 0,
      category: data['category'] as string,
      subCategoryId: data['subCategoryId'] != null ? Number(data['subCategoryId']) : undefined,
      subCategory: (data['subCategory'] as string | undefined) ?? undefined,
      comment: normalizeComment(data['comment']),
      createdAt: (data['createdAt'] as string) ?? '',
      adjustmentId: (data['adjustmentId'] as string) ?? undefined,
    };

    if (data['isSplit']) {
      tx.isSplit = true;
      tx.paidBy = data['paidBy'] as 'me' | number;
      tx.splitBy = (data['splitBy'] as number[]) ?? [];
      tx.splitType = (data['splitType'] as 'split' | 'custom') ?? 'split';
      tx.totalAmount = Number(data['totalAmount']) || 0;
      tx.customSplitAmounts =
        (data['customSplitAmounts'] as Partial<Record<'me' | number, number>> | undefined) ??
        undefined;
      tx.splitPaidPersonIds = (data['splitPaidPersonIds'] as number[]) ?? [];
    }

    return tx;
  }

  /** `refetchInterval` (ms) keeps checking while the caller is on screen and the app is in front. */
  getPendingTransactionsQuery(options: { refetchInterval?: number } = {}) {
    return injectQuery(() => ({
      ...options,
      queryKey: ['pendingTransactions'],
      staleTime: PENDING_STALE_TIME,
      queryFn: () => this.fetchPendingTransactions(),
    }));
  }

  async fetchPendingTransactions(): Promise<PendingTransaction[]> {
    const snapshot = await getDocs(collection(db, 'adjustments-temp'));
    return snapshot.docs.map((docSnap) => toPendingTransaction(docSnap));
  }

  /** Kiosk only: the requests the admin sent that are still waiting to be filled in. */
  getKioskRequestsQuery() {
    return injectQuery(() => ({
      queryKey: ['kioskRequests'],
      staleTime: PENDING_STALE_TIME,
      queryFn: () => this.fetchKioskRequests(),
    }));
  }

  async fetchKioskRequests(): Promise<PendingTransaction[]> {
    const snapshot = await getDocs(
      query(collection(db, 'adjustments-temp'), where('requestStatus', '==', 'awaiting-kiosk')),
    );
    return snapshot.docs.map((docSnap) => toPendingTransaction(docSnap));
  }

  /** Kiosk only: what this user submitted that the admin hasn't accepted or declined yet. */
  getKioskSubmissionsQuery() {
    return injectQuery(() => ({
      queryKey: ['kioskSubmissions'],
      // The admin accepts and declines on another device, so check again whenever it is shown.
      staleTime: 0,
      refetchOnWindowFocus: true,
      queryFn: () => this.fetchKioskSubmissions(),
    }));
  }

  async fetchKioskSubmissions(): Promise<PendingTransaction[]> {
    const uid = this.authService.user()?.uid;
    if (!uid) throw new Error('You are signed out. Please sign in again.');

    const snapshot = await getDocs(
      query(collection(db, 'adjustments-temp'), where('createdByUid', '==', uid)),
    );
    return selectKioskSubmissions(snapshot.docs.map((docSnap) => toPendingTransaction(docSnap)));
  }

  /** Admin: sends a transaction to the kiosk to fill in. The amount may be 0. */
  async createKioskRequest(input: NewTransactionInput): Promise<string> {
    const uid = this.authService.user()?.uid;
    return this.createPendingTransaction(
      { ...input, isSplit: false, splitBy: [], adjustmentId: undefined },
      'admin',
      { requestStatus: 'awaiting-kiosk', requestedByUid: uid },
    );
  }

  /** Kiosk: fills in a request and sends it back for the admin to review. */
  async answerKioskRequest(id: string, answer: KioskRequestAnswer): Promise<void> {
    const uid = this.authService.user()?.uid;
    if (!uid) throw new Error('You are signed out. Please sign in again.');

    const { set, clear } = kioskAnswerFields(answer, uid, new Date().toISOString());
    const update: Record<string, unknown> = { ...set };
    for (const field of clear) update[field] = deleteField();

    await this.updateRequest(id, update);
  }

  /** Kiosk: sends a request back without filling it in, with a reason. */
  async declineKioskRequest(id: string, note: string): Promise<void> {
    await this.updateRequest(id, {
      requestStatus: 'declined',
      requestNote: note.trim().slice(0, KIOSK_REQUEST_NOTE_MAX),
      respondedAt: new Date().toISOString(),
    });
  }

  private async updateRequest(id: string, update: Record<string, unknown>): Promise<void> {
    try {
      await updateDoc(doc(db, 'adjustments-temp', id), update);
    } catch (error) {
      // The admin cancelled or already handled it.
      if (isNotFound(error)) throw new Error('This request was cancelled.');
      throw error;
    }
  }

  async createPendingTransaction(
    input: NewTransactionInput,
    sourceRole: PendingTransaction['sourceRole'] = 'kiosk',
    extra: Pick<PendingTransaction, 'requestStatus' | 'requestedByUid'> = {},
  ): Promise<string> {
    const currentUser = this.authService.user();
    if (!currentUser?.uid) {
      throw new Error('You are signed out. Please sign in again.');
    }

    const pendingRef = doc(collection(db, 'adjustments-temp'));
    const pendingData = stripUndefinedFields({
      ...input,
      isSplit: input.isSplit ?? false,
      splitBy: input.splitBy ?? [],
      totalAmount: input.totalAmount ?? input.amount,
      createdAt: new Date().toISOString(),
      createdByUid: currentUser.uid,
      sourceRole,
      status: 'pending' as const,
      ...extra,
    });

    await setDoc(pendingRef, pendingData);
    return pendingRef.id;
  }

  async updatePendingTransaction(id: string, input: Partial<NewTransactionInput>): Promise<void> {
    const pendingRef = doc(db, 'adjustments-temp', id);
    const sanitized = stripUndefinedFields({
      ...input,
      totalAmount: input.totalAmount ?? input.amount,
    });

    await updateDoc(pendingRef, sanitized);
  }

  async acceptPendingTransaction(
    id: string,
    overrides?: Partial<NewTransactionInput>,
  ): Promise<void> {
    // The pending doc is only deleted at the end, so a concurrent call would create a duplicate.
    if (this.acceptingPendingIds.has(id)) {
      return;
    }

    this.acceptingPendingIds.add(id);
    try {
      await this.commitPendingTransaction(id, overrides);
    } finally {
      this.acceptingPendingIds.delete(id);
    }
  }

  private async commitPendingTransaction(
    id: string,
    overrides?: Partial<NewTransactionInput>,
  ): Promise<void> {
    const pendingRef = doc(db, 'adjustments-temp', id);
    const pendingSnap = await getDoc(pendingRef);

    if (!pendingSnap.exists()) {
      return;
    }

    const data = pendingSnap.data();
    const sourceRole = data['sourceRole'] === 'admin' ? 'admin' : 'kiosk';
    const pendingInput = {
      ...data,
      ...overrides,
      date: (overrides?.date ?? data['date'] ?? new Date().toISOString().slice(0, 10)) as string,
      description: (overrides?.description ??
        data['description'] ??
        'Pending transaction') as string,
      category: (overrides?.category ?? data['category'] ?? 'Utilities') as string,
      subCategoryId:
        overrides?.subCategoryId ??
        (data['subCategoryId'] != null ? Number(data['subCategoryId']) : undefined),
      subCategory:
        overrides?.subCategory ?? (data['subCategory'] as string | undefined) ?? undefined,
      comment: overrides?.comment ?? normalizeComment(data['comment']),
      amount: Number(overrides?.amount ?? data['amount'] ?? 0),
      adjustmentId: (overrides?.adjustmentId ?? data['adjustmentId']) as string | undefined,
      totalAmount: Number(overrides?.totalAmount ?? data['totalAmount'] ?? data['amount'] ?? 0),
    };
    const resolvedInput = resolvePendingAcceptSplit(sourceRole, pendingInput, overrides);

    const input: NewTransactionInput = {
      date: resolvedInput.date as string,
      description: resolvedInput.description as string,
      category: resolvedInput.category as string,
      subCategoryId: resolvedInput.subCategoryId,
      subCategory: resolvedInput.subCategory,
      comment: resolvedInput.comment,
      amount: Number(resolvedInput.amount ?? 0),
      adjustmentId: resolvedInput.adjustmentId,
      isSplit: resolvedInput.isSplit,
      paidBy: resolvedInput.paidBy,
      splitBy: resolvedInput.splitBy,
      splitType: resolvedInput.splitType,
      totalAmount: Number(resolvedInput.totalAmount ?? resolvedInput.amount ?? 0),
      customSplitAmounts: resolvedInput.customSplitAmounts,
    };

    // Only a transaction moved here with a settled split has these (see moveTransactionToPending).
    const settledIds = (data['splitPaidPersonIds'] as number[] | undefined) ?? [];
    await this.createTransaction(input, settledIds.length ? { id, paidIds: settledIds } : undefined);
    await deleteDoc(pendingRef);
  }

  async declinePendingTransaction(id: string): Promise<void> {
    await deleteDoc(doc(db, 'adjustments-temp', id));
  }

  /**
   * `settled` brings back a split that was settled before it went to pending: who has settled,
   * and its old id, which the settlement history points to.
   */
  async createTransaction(
    input: NewTransactionInput,
    settled?: { id: string; paidIds: number[] },
  ): Promise<string> {
    const monthName = monthNameFromDateString(input.date);
    const createdAt = new Date().toISOString();

    const isTripTransaction = Boolean(input.adjustmentId); // Determine if this is a trip transaction based on the presence of an adjustmentId

    const batch = writeBatch(db);

    if (!isTripTransaction) {
      const expensesRef = collection(db, 'expenses');
      const existingSnapshot = await getDocs(
        query(expensesRef, where('MonthName', '==', monthName)),
      );
      const existingExpenseDoc = existingSnapshot.docs[0] ?? null;

      if (existingExpenseDoc) {
        batch.update(existingExpenseDoc.ref, { [input.category]: increment(input.amount) });
      } else {
        const newExpense: Record<string, string | number> = {
          MonthName: monthName,
          TotalWage: this.budgetSettingsService.getDefaultTotalWage(),
        };
        for (const name of CATEGORY_NAMES) {
          newExpense[name] = name === input.category ? input.amount : 0;
        }
        batch.set(doc(collection(db, 'expenses')), newExpense);
      }
    } else if (input.adjustmentId) {
      updateLinkedTotals(
        batch,
        input.adjustmentId,
        linkedTotalsDelta(null, { category: input.category, amount: input.amount }),
      );
    }

    const transactionRef = settled
      ? doc(db, 'transactions', settled.id)
      : doc(collection(db, 'transactions'));
    const txData: Record<string, unknown> = {
      monthName,
      date: input.date,
      description: input.description,
      amount: input.amount,
      category: input.category,
      createdAt,
    };
    if (input.subCategoryId != null) {
      txData['subCategoryId'] = input.subCategoryId;
      txData['subCategory'] = input.subCategory ?? '';
    }
    if (input.comment !== undefined) {
      txData['comment'] = input.comment.trim();
    }
    if (input.adjustmentId) {
      txData['adjustmentId'] = input.adjustmentId;
    }
    if (input.isSplit) {
      const paidBy = input.paidBy ?? 'me';
      const splitBy = input.splitBy ?? [];
      const splitType = input.splitType ?? 'split';

      txData['isSplit'] = true;
      txData['paidBy'] = paidBy;
      txData['splitBy'] = splitBy;
      txData['splitType'] = splitType;
      txData['totalAmount'] = input.totalAmount ?? input.amount;
      if (input.customSplitAmounts) {
        txData['customSplitAmounts'] = input.customSplitAmounts;
      }
      txData['splitPaidPersonIds'] = settled?.paidIds ?? [];
    }
    batch.set(transactionRef, txData);

    await batch.commit();
    await this.syncMarker.bump();

    return transactionRef.id;
  }

  async updateTransaction(oldTx: Transaction, input: NewTransactionInput): Promise<void> {
    const newMonthName = monthNameFromDateString(input.date);
    const isTripTransaction = Boolean(oldTx.adjustmentId); // Determine if this is a trip transaction based on the presence of an adjustmentId
    const batch = writeBatch(db);
    const expensesRef = collection(db, 'expenses');

    if (!isTripTransaction) {
      // 1. Revert old amount from original month & category summary
      const oldExpenseSnap = await getDocs(
        query(expensesRef, where('MonthName', '==', oldTx.monthName)),
      );
      const oldExpenseDoc = oldExpenseSnap.docs[0] ?? null;

      if (oldExpenseDoc) {
        batch.update(oldExpenseDoc.ref, {
          [oldTx.category]: increment(-oldTx.amount),
        });
      }

      // 2. Apply new amount to new month & category summary
      const newExpenseSnap = await getDocs(
        query(expensesRef, where('MonthName', '==', newMonthName)),
      );
      const newExpenseDoc = newExpenseSnap.docs[0] ?? null;

      if (newExpenseDoc) {
        batch.update(newExpenseDoc.ref, {
          [input.category]: increment(input.amount),
        });
      } else {
        // If transitioning to a new month that doesn't exist yet in expenses
        const newExpense: Record<string, string | number> = {
          MonthName: newMonthName,
          TotalWage: this.budgetSettingsService.getDefaultTotalWage(),
        };
        for (const name of CATEGORY_NAMES) {
          newExpense[name] = name === input.category ? input.amount : 0;
        }
        batch.set(doc(expensesRef), newExpense);
      }
    } else if (oldTx.adjustmentId) {
      // Keep the linked trip's total and category totals in sync with transaction edits
      updateLinkedTotals(
        batch,
        oldTx.adjustmentId,
        linkedTotalsDelta(
          { category: oldTx.category, amount: oldTx.amount },
          { category: input.category, amount: input.amount },
        ),
      );
    }

    // 3. Update the transaction document itself
    const txRef = doc(db, 'transactions', oldTx.id);
    const updateData: Record<string, unknown> = {
      date: input.date,
      monthName: newMonthName,
      description: input.description,
      category: input.category,
      amount: input.amount,
    };
    if (input.subCategoryId != null) {
      updateData['subCategoryId'] = input.subCategoryId;
      updateData['subCategory'] = input.subCategory ?? '';
    } else if (oldTx.subCategoryId != null) {
      updateData['subCategoryId'] = -1;
      updateData['subCategory'] = '';
    }
    updateData['comment'] = input.comment?.trim() ?? '';
    if (oldTx.adjustmentId) {
      updateData['adjustmentId'] = oldTx.adjustmentId;
    }
    const split = splitUpdateFields(oldTx, input);
    Object.assign(updateData, split.set);
    for (const field of split.clear) {
      updateData[field] = deleteField();
    }
    batch.update(txRef, updateData);

    await batch.commit();
    await this.syncMarker.bump();
  }

  /**
   * Saves an edit dated in a month that hasn't started: takes the transaction out of its month and
   * puts it in the pending list, in one batch, so that month's record isn't created early.
   */
  async moveTransactionToPending(oldTx: Transaction, input: NewTransactionInput): Promise<void> {
    const uid = this.authService.user()?.uid;
    if (!uid) throw new Error('You are signed out. Please sign in again.');

    // Read again: the transaction is deleted here, so a stale copy could lose a settlement
    // made on another phone, or take the amount out of the month twice.
    const txRef = doc(db, 'transactions', oldTx.id);
    const txSnap = await getDoc(txRef);
    if (!txSnap.exists()) throw new Error(`Transaction ${oldTx.id} not found.`);
    const current = this.mapTransaction(txSnap.data(), txSnap.id);

    // Once someone has settled, the money can't change (same rule as the edit form).
    const settledIds = current.splitPaidPersonIds ?? [];
    const money: Partial<NewTransactionInput> = settledIds.length
      ? {
          amount: current.amount,
          isSplit: true,
          paidBy: current.paidBy,
          splitBy: current.splitBy,
          splitType: current.splitType,
          totalAmount: current.totalAmount,
          customSplitAmounts: current.customSplitAmounts,
        }
      : {
          isSplit: input.isSplit ?? false,
          splitBy: input.splitBy ?? [],
          totalAmount: input.totalAmount ?? input.amount,
        };

    const batch = writeBatch(db);
    const monthSnap = await getDocs(
      query(collection(db, 'expenses'), where('MonthName', '==', current.monthName)),
    );
    const monthDoc = monthSnap.docs[0] ?? null;
    if (monthDoc) {
      batch.update(monthDoc.ref, { [current.category]: increment(-current.amount) });
    }

    batch.delete(txRef);
    batch.set(
      doc(db, 'adjustments-temp', current.id),
      stripUndefinedFields({
        ...input,
        ...money,
        splitPaidPersonIds: settledIds.length ? settledIds : undefined,
        createdAt: new Date().toISOString(),
        createdByUid: uid,
        sourceRole: 'admin' as const,
        status: 'pending' as const,
      }),
    );

    await batch.commit();
    await this.syncMarker.bump();
  }

  async deleteTransaction(target: string | Transaction): Promise<void> {
    let transactionId: string;
    let monthName: string;
    let category: string;
    let amount: number;
    let adjustmentId: string | undefined;

    // 1. Resolve parameters whether an ID or a full object is passed
    if (typeof target === 'string') {
      transactionId = target;
      const txRef = doc(db, 'transactions', transactionId);
      const txSnap = await getDoc(txRef);

      if (!txSnap.exists()) {
        throw new Error(`Transaction ${transactionId} not found.`);
      }

      const txData = txSnap.data();
      monthName = txData['monthName'] as string;
      category = txData['category'] as string;
      amount = Number(txData['amount']) || 0;
      adjustmentId = (txData['adjustmentId'] as string) ?? undefined;
    } else {
      transactionId = target.id;
      monthName = target.monthName;
      category = target.category;
      amount = target.amount;
      adjustmentId = target.adjustmentId;
    }

    const isTripTransaction = Boolean(adjustmentId); // Determine if this is a trip transaction based on the presence of an adjustmentId
    const batch = writeBatch(db);

    if (!isTripTransaction) {
      // 2. Decrement amount from expenses summary document
      const expensesRef = collection(db, 'expenses');
      const existingSnapshot = await getDocs(
        query(expensesRef, where('MonthName', '==', monthName)),
      );
      const existingExpenseDoc = existingSnapshot.docs[0] ?? null;
      if (existingExpenseDoc) {
        batch.update(existingExpenseDoc.ref, {
          [category]: increment(-amount),
        });
      }
    } else if (adjustmentId) {
      // Remove this transaction's contribution from the linked trip total and its category
      updateLinkedTotals(batch, adjustmentId, linkedTotalsDelta({ category, amount }, null));
    }

    // 3. Delete the transaction document
    const transactionRef = doc(db, 'transactions', transactionId);
    batch.delete(transactionRef);

    await batch.commit();
    await this.syncMarker.bump();
  }

  async fetchAllTransactionsForExport(): Promise<Transaction[]> {
    const snapshot = await getDocs(collection(db, 'transactions'));

    return snapshot.docs
      .map((document) => this.mapTransaction(document.data(), document.id))
      .sort(compareNewestFirst);
  }

  async fetchAllSplitTransactions(): Promise<Transaction[]> {
    const transactionsRef = collection(db, 'transactions');
    const snapshot = await getDocs(query(transactionsRef, where('isSplit', '==', true)));
    return snapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        monthName: data['monthName'] as string,
        date: data['date'] as string,
        description: data['description'] as string,
        category: data['category'] as string,
        subCategoryId: data['subCategoryId'] != null ? Number(data['subCategoryId']) : undefined,
        subCategory: (data['subCategory'] as string | undefined) ?? undefined,
        amount: Number(data['amount']) || 0,
        createdAt: data['createdAt'] as string,
        adjustmentId: (data['adjustmentId'] as string) ?? undefined,
        isSplit: true,
        paidBy: data['paidBy'] as 'me' | number,
        splitBy: (data['splitBy'] as number[]) ?? [],
        splitType: (data['splitType'] as 'split' | 'custom') ?? 'split',
        totalAmount: Number(data['totalAmount']) || 0,
        customSplitAmounts:
          (data['customSplitAmounts'] as Partial<Record<'me' | number, number>> | undefined) ??
          undefined,
        splitPaidPersonIds: (data['splitPaidPersonIds'] as number[]) ?? [],
      } satisfies Transaction;
    });
  }

  async updateSplitPaidPersons(transactionId: string, paidPersonIds: number[]): Promise<void> {
    const txRef = doc(db, 'transactions', transactionId);
    await updateDoc(txRef, { splitPaidPersonIds: paidPersonIds });
    await this.syncMarker.bump();
  }
}
