import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SheetComponent } from './sheet';

describe('SheetComponent', () => {
  const proto = HTMLDialogElement.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'showModal');

  beforeEach(() => {
    // jsdom has no showModal. Browsers focus the first button inside, which is Close.
    Object.defineProperty(proto, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
        this.querySelector('button')!.focus();
      },
    });
  });

  afterEach(() => {
    if (original) Object.defineProperty(proto, 'showModal', original);
    else delete (proto as Partial<HTMLDialogElement>).showModal;
  });

  it('opens with the focus on the sheet, not ringed around the Close button', async () => {
    const fixture = TestBed.createComponent(SheetComponent);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(dialog);
    fixture.destroy();
  });
});
