import { act, cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToggleIconTooltip } from '../src/components/common/ToggleIconTooltip';
import { getToggleHoldTooltip, installToggleIconHold } from '../src/utils/toggleIconHold';

function mockRect(el: HTMLElement, rect: { top: number; left: number; width: number; height: number }) {
  const full = {
    ...rect,
    bottom: rect.top + rect.height,
    right: rect.left + rect.width,
    x: rect.left,
    y: rect.top,
    toJSON: () => ({}),
  };
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => full,
  });
}

function createButton(opts: { holdLabel?: string; tone?: string; top?: number; left?: number; disabled?: boolean } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  if (opts.holdLabel !== undefined) btn.setAttribute('data-toggle-hold-label', opts.holdLabel);
  if (opts.tone !== undefined) btn.setAttribute('data-tone', opts.tone);
  if (opts.disabled) btn.disabled = true;
  mockRect(btn, { top: opts.top ?? 120, left: opts.left ?? 100, width: 40, height: 40 });
  document.body.appendChild(btn);
  return btn;
}

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: { pointerId?: number; pointerType?: string; button?: number; clientX?: number; clientY?: number; isPrimary?: boolean } = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 120,
    clientY: init.clientY ?? 140,
  });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'touch' });
  Object.defineProperty(event, 'isPrimary', { value: init.isPrimary ?? true });
  target.dispatchEvent(event);
  return event;
}

function dispatchClick(target: EventTarget, detail = 1): MouseEvent {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    detail,
  });
  target.dispatchEvent(event);
  return event;
}

describe('toggleIconHold', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('allows quick taps (< 350 ms) without showing the tooltip', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton({ holdLabel: 'Rest day', tone: 'SR' });
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(200);
    expect(getToggleHoldTooltip()).toBeNull();

    dispatchPointer(window, 'pointerup', { clientX: 120, clientY: 140 });
    const clickEvt = dispatchClick(btn, 1);

    expect(getToggleHoldTooltip()).toBeNull();
    expect(clickEvt.defaultPrevented).toBe(false);
    expect(onClick).toHaveBeenCalledTimes(1);
    uninstall();
  });

  it('shows the tooltip at >= 350 ms and suppresses click when released inside', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton({ holdLabel: 'Filters', tone: 'COND' });
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(349);
    expect(getToggleHoldTooltip()).toBeNull();

    vi.advanceTimersByTime(1);
    expect(getToggleHoldTooltip()).toEqual({
      label: 'Filters',
      tone: 'COND',
      rect: { top: 120, left: 100, width: 40, height: 40, bottom: 160, right: 140 },
    });

    dispatchPointer(window, 'pointerup', { clientX: 120, clientY: 140 });
    expect(getToggleHoldTooltip()).toBeNull();

    const clickEvt = dispatchClick(btn, 1);
    expect(clickEvt.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    uninstall();
  });

  it('cancels permanently if pointer slides outside before 350 ms, even if moved back inside', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton({ holdLabel: 'Floor Exercise', tone: 'FX' });
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(100);

    // Within 4px tolerance is still inside (left = 100 -> 96 is inside)
    dispatchPointer(window, 'pointermove', { clientX: 97, clientY: 140 });
    vi.advanceTimersByTime(50);

    // Beyond 4px tolerance cancels immediately (left = 100 -> 95 is outside)
    dispatchPointer(window, 'pointermove', { clientX: 95, clientY: 140 });
    // Move back inside before 350ms
    dispatchPointer(window, 'pointermove', { clientX: 120, clientY: 140 });

    vi.advanceTimersByTime(300);
    expect(getToggleHoldTooltip()).toBeNull();

    dispatchPointer(window, 'pointerup', { clientX: 120, clientY: 140 });
    const clickEvt = dispatchClick(btn, 1);
    expect(clickEvt.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    uninstall();
  });

  it('hides the tooltip immediately on slide-out after 350 ms and suppresses click', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton({ holdLabel: 'Mute' });
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(350);
    expect(getToggleHoldTooltip()?.label).toBe('Mute');

    dispatchPointer(window, 'pointermove', { clientX: 200, clientY: 140 });
    expect(getToggleHoldTooltip()).toBeNull();

    dispatchPointer(window, 'pointerup', { clientX: 200, clientY: 140 });
    const clickEvt = dispatchClick(btn, 1);
    expect(clickEvt.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    uninstall();
  });

  it('leaves buttons without data-toggle-hold-label completely unaffected', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton();
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(500);
    expect(getToggleHoldTooltip()).toBeNull();

    dispatchPointer(window, 'pointermove', { clientX: 250, clientY: 250 });
    dispatchPointer(window, 'pointerup', { clientX: 120, clientY: 140 });
    const clickEvt = dispatchClick(btn, 1);
    expect(clickEvt.defaultPrevented).toBe(false);
    expect(onClick).toHaveBeenCalledTimes(1);
    uninstall();
  });

  it('never blocks keyboard activation (click with detail === 0)', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton({ holdLabel: 'Timer' });
    const onClick = vi.fn();
    btn.addEventListener('click', onClick);

    // Arm suppression via a held pointer gesture
    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(350);
    dispatchPointer(window, 'pointerup', { clientX: 120, clientY: 140 });

    // Keyboard Enter/Space fires click with detail === 0
    const keyClick = dispatchClick(btn, 0);
    expect(keyClick.defaultPrevented).toBe(false);
    expect(onClick).toHaveBeenCalledTimes(1);
    uninstall();
  });

  it('ignores disabled buttons and suppresses touch contextmenu while holding', () => {
    const uninstall = installToggleIconHold();
    const disabledBtn = createButton({ holdLabel: 'Disabled', disabled: true });

    dispatchPointer(disabledBtn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(400);
    expect(getToggleHoldTooltip()).toBeNull();

    const activeBtn = createButton({ holdLabel: 'Active' });
    dispatchPointer(activeBtn, 'pointerdown', { pointerType: 'touch', clientX: 120, clientY: 140 });
    const ctxEvt = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    activeBtn.dispatchEvent(ctxEvt);
    expect(ctxEvt.defaultPrevented).toBe(true);

    dispatchPointer(window, 'pointerup', { pointerType: 'touch', clientX: 120, clientY: 140 });
    uninstall();
  });

  it('cancels hold and hides tooltip on scroll', () => {
    const uninstall = installToggleIconHold();
    const btn = createButton({ holdLabel: 'Challenge' });

    dispatchPointer(btn, 'pointerdown', { clientX: 120, clientY: 140 });
    vi.advanceTimersByTime(350);
    expect(getToggleHoldTooltip()?.label).toBe('Challenge');

    window.dispatchEvent(new Event('scroll'));
    expect(getToggleHoldTooltip()).toBeNull();
    uninstall();
  });

  it('renders ToggleIconTooltip portal above or below depending on top clearance', () => {
    render(createElement(ToggleIconTooltip));
    const topBtn = createButton({ holdLabel: 'Top Header Tool', tone: 'PB', top: 20, left: 200 });

    act(() => {
      dispatchPointer(topBtn, 'pointerdown', { clientX: 220, clientY: 40 });
      vi.advanceTimersByTime(350);
    });

    const belowTooltip = screen.getByRole('tooltip');
    expect(belowTooltip.textContent).toBe('Top Header Tool');
    expect(belowTooltip.style.top).toBe('70px');
    expect(belowTooltip.style.transform).toMatch(/^translate\(-50%(?:,\s*0(?:px)?)?\)$/);
    expect(belowTooltip.querySelector('.kh-hold-tooltip')?.getAttribute('data-tone')).toBe('PB');

    act(() => {
      dispatchPointer(window, 'pointerup', { clientX: 220, clientY: 40 });
    });
    expect(screen.queryByRole('tooltip')).toBeNull();

    const midBtn = createButton({ holdLabel: 'Mid Page Filter', tone: 'FX', top: 150, left: 200 });
    act(() => {
      dispatchPointer(midBtn, 'pointerdown', { clientX: 220, clientY: 170 });
      vi.advanceTimersByTime(350);
    });

    const aboveTooltip = screen.getByRole('tooltip');
    expect(aboveTooltip.textContent).toBe('Mid Page Filter');
    expect(aboveTooltip.style.top).toBe('140px');
    expect(aboveTooltip.style.transform).toBe('translate(-50%, -100%)');
  });
});
