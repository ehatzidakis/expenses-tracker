/** Shared look for the selector pills (months, trips, one-off filters). 44px tall for thumbs. */
export const PILL_BASE =
  'min-h-11 px-4 rounded-xl text-[13px] font-medium whitespace-nowrap border transition-colors duration-150 shrink-0 cursor-pointer';
export const ACTIVE_PILL = 'bg-ember text-ground border-ember';
export const IDLE_PILL = 'bg-transparent text-ink-2 border-edge hover:border-ink-4 hover:text-ink';

/** The look of a pager pill, without its padding or its share of the row. */
const QUICK_PILL_SHAPE =
  'min-h-11 truncate text-center rounded-xl text-[13px] font-medium whitespace-nowrap border transition-colors duration-150 cursor-pointer';

/** An idle pager pill (month or trip) that shares what is left of the row with its siblings. */
export const QUICK_PILL = 'flex-1 basis-0 min-w-0 px-2 ' + QUICK_PILL_SHAPE;

/** The selected pager pill keeps its whole name (up to 60% of the pills); idle pills give up the room. */
export const QUICK_PILL_GROW = 'flex-none max-w-[60%] px-3 ' + QUICK_PILL_SHAPE;

/** An idle pill in the scrolling strip. PagerStripDirective works out its share of the row. */
export const STRIP_PILL =
  'flex-[0_0_var(--pager-idle,22%)] min-w-0 px-2 snap-start [touch-action:pan-x_pan-y] ' +
  QUICK_PILL_SHAPE;
/** The selected pill in the strip: its whole name, up to 60% of the strip, as in the still row. */
export const STRIP_PILL_GROW = QUICK_PILL_GROW + ' snap-start [touch-action:pan-x_pan-y]';

/**
 * Pager row: newer arrow, pills, older arrow, then the calendar past a hairline.
 * Each group has its own form: bare arrows step, outlined pills choose, a filled tile opens
 * the picker. The row anchors the calendar panel.
 */
export const PAGER_ROW = 'relative flex items-center gap-1.5';
export const PAGER_PILLS = 'flex min-w-0 flex-1 gap-1.5';

/**
 * The pills when there are more than three: one strip that scrolls by hand and settles on a pill.
 * The 4px of padding, taken back by the margin, keeps focus rings from being cut off.
 */
export const PAGER_STRIP =
  'flex min-w-0 flex-1 items-center gap-1.5 -m-1 p-1 scroll-px-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [touch-action:pan-x_pan-y] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
/** Where the strip passes into an older year. */
export const PAGER_YEAR = 'shrink-0 text-[12px] text-ink-3 tabular-nums';

/**
 * The trip strip's year: its digits stacked upright between two hairlines, so it takes a pill's
 * height, not its width. 10px keeps four digits within a pill's 44px.
 */
export const PAGER_YEAR_VERTICAL =
  // Physical left/right (border-l/r, pl/pr): in vertical text, border-x and px fall on top and bottom.
  'shrink-0 [writing-mode:vertical-rl] [text-orientation:upright] border-l border-r border-ink/20 pl-1.5 pr-1.5 text-[10px] font-medium leading-none text-ink-2 tabular-nums';

/**
 * The step arrows: the calendar's 44px raised tile with a bold cream chevron, so they read as
 * tools beside the pills (the choices). Disabled, the whole tile fades and stays put on hover.
 */
export const PAGER_ARROW =
  'flex size-11 shrink-0 items-center justify-center rounded-xl bg-raised text-ink transition-colors duration-150 cursor-pointer hover:bg-raised-hi disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-raised';

/** The step arrows' chevrons: 20px strokes, drawn with stroke-width 2 and round caps. */
export const PAGER_CHEVRON_LEFT_PATH = 'M12.25 4.5 6.75 10l5.5 5.5';
export const PAGER_CHEVRON_RIGHT_PATH = 'M7.75 4.5l5.5 5.5-5.5 5.5';

/** Hairline between the arrows and pills and the calendar. */
export const PAGER_DIVIDER = 'h-6 w-px shrink-0 bg-ink/10';

/** The calendar: a filled 44px raised tile with no outline, so it reads as a tool, not a choice. */
const PAGER_CALENDAR_SHAPE =
  'flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 cursor-pointer';
export const PAGER_CALENDAR =
  PAGER_CALENDAR_SHAPE + ' bg-raised text-ink-2 hover:bg-raised-hi hover:text-ink';
/** The calendar while its panel is open: the accent ring of an active segment. */
export const PAGER_CALENDAR_OPEN =
  PAGER_CALENDAR_SHAPE + ' bg-raised-hi text-ink ring-1 ring-inset ring-ember/60';

/** 20x20 chevrons (evenodd) for the pager arrows and the calendar's year steps. */
export const CHEVRON_LEFT_PATH =
  'M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z';
export const CHEVRON_RIGHT_PATH =
  'M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z';

/** Panel opened by the pager's calendar button, under the row's right edge. */
export const PICKER_PANEL =
  'absolute right-0 top-full mt-2 z-30 w-64 bg-raised border border-edge rounded-2xl p-3 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.7)]';

/** 20x20 calendar glyph (evenodd) for the pager's calendar button. */
export const CALENDAR_ICON_PATH =
  'M5.75 2a.75.75 0 01.75.75V4h7V2.75a.75.75 0 011.5 0V4h.25A2.75 2.75 0 0118 6.75v8.5A2.75 2.75 0 0115.25 18H4.75A2.75 2.75 0 012 15.25v-8.5A2.75 2.75 0 014.75 4H5V2.75A.75.75 0 015.75 2zm-1 5.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H4.75z';

/** Segmented switch: a teak-edge frame holding equal segments (Month / Trips / One-offs, Yes / No). */
export const SEGMENT_FRAME = 'grid rounded-xl border border-edge p-0.5';
export const SEGMENT_BASE =
  'min-h-11 rounded-[10px] text-[13px] font-medium transition-colors duration-150 cursor-pointer';
export const SEGMENT_ON = 'bg-ember/20 text-ink ring-1 ring-inset ring-ember/60';
export const SEGMENT_OFF = 'text-ink-3 hover:text-ink';
/** Compact segmented switch for a section header (Recent's Added / Date). Pair with SEGMENT_ON / SEGMENT_OFF. */
export const SEGMENT_FRAME_SM = 'grid rounded-lg border border-edge p-px';
export const SEGMENT_BASE_SM =
  'min-h-6 rounded-md px-2 text-[11px] font-medium transition-colors duration-150 cursor-pointer';

/** Text field on the ground: smoked glass, teak edge, ember border on focus. Type size comes from styles.css. */
export const FIELD =
  'w-full min-h-12 rounded-xl border border-edge bg-panel px-3.5 text-ink placeholder:text-ink-4 transition-colors focus:border-ember focus-visible:outline-none';
export const FIELD_LABEL = 'text-[13px] font-medium text-ink-2';
export const FIELD_ERROR = 'text-[12px] text-cherry';

/** Buttons. Primary is the one main action; secondary is a quiet outline; danger is a cherry outline, never a solid red fill. */
export const BUTTON_PRIMARY =
  'min-h-12 rounded-xl bg-ember px-4 text-[15px] font-semibold text-ground transition-[background-color,transform] duration-150 hover:bg-ember-ink active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
export const BUTTON_SECONDARY =
  'min-h-11 rounded-xl border border-edge px-4 text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:border-ink-4 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
/** Secondary at form size, for a Cancel beside a 48px primary or danger button. */
export const BUTTON_SECONDARY_LG =
  'min-h-12 rounded-xl border border-edge px-4 text-[15px] font-medium text-ink-2 transition-colors duration-150 hover:border-ink-4 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
/** Danger at row size, beside a 44px secondary button in a settings row. */
export const BUTTON_DANGER_SM =
  'min-h-11 rounded-xl border border-cherry/35 px-4 text-[13px] font-medium text-cherry transition-colors duration-150 hover:bg-cherry-deep/50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';
export const BUTTON_DANGER =
  'min-h-12 rounded-xl border border-cherry/35 px-4 text-[15px] font-medium text-cherry transition-colors duration-150 hover:bg-cherry-deep/50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';

/** Message wells for a failed or finished action. */
export const ERROR_WELL =
  'rounded-xl border border-cherry/30 bg-cherry-deep/60 px-3.5 py-3 text-[13px] text-cherry';
export const SUCCESS_WELL =
  'rounded-xl border border-avocado/30 bg-avocado-deep/60 px-3.5 py-3 text-[13px] text-avocado-ink';

/** A centred confirmation dialog on the same walnut scrim as the sheet. Pair with DIALOG_PANEL inside. */
export const DIALOG =
  'm-auto w-[calc(100%-2rem)] max-w-sm bg-transparent p-0 text-ink outline-none backdrop:bg-[rgb(8_5_4/0.72)] backdrop:backdrop-blur-[3px]';
export const DIALOG_PANEL =
  'animate-fade-in rounded-2xl border border-edge bg-panel p-5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]';
