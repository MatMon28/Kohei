import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stepper } from '../src/components/common/Controls';

function mockRect(el: HTMLElement, rect = { top: 100, left: 100, width: 36, height: 36 }) {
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

function StepperHarness({
  initial = 10,
  min = 0,
  max = 50,
  step = 1,
  onChangeSpy,
}: {
  initial?: number;
  min?: number;
  max?: number;
  step?: number;
  onChangeSpy?: (val: number) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Stepper
      label="Test stepper"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(next) => {
        setValue(next);
        onChangeSpy?.(next);
      }}
    />
  );
}

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
  init: { pointerId?: number; pointerType?: string; button?: number; clientX?: number; clientY?: number; isPrimary?: boolean } = {},
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    button: init.button ?? 0,
    clientX: init.clientX ?? 118,
    clientY: init.clientY ?? 118,
  });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'touch' });
  Object.defineProperty(event, 'isPrimary', { value: init.isPrimary ?? true });
  target.dispatchEvent(event);
  return event;
}

describe('Stepper press-and-hold auto-repeat', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('steps once on a quick tap (< 360 ms)', () => {
    const spy = vi.fn();
    render(<StepperHarness initial={10} onChangeSpy={spy} />);
    const plus = screen.getByRole('button', { name: '+1' });
    mockRect(plus);

    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(180);
      dispatchPointer(plus, 'pointerup', { clientX: 118, clientY: 118 });
      fireEvent.click(plus, { detail: 1 });
    });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenLastCalledWith(11);
  });

  it('auto-repeats after 360 ms, accelerates after 6 ticks, and suppresses click on release', () => {
    const spy = vi.fn();
    render(<StepperHarness initial={0} max={50} onChangeSpy={spy} />);
    const plus = screen.getByRole('button', { name: '+1' });
    mockRect(plus);

    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(359);
    });
    expect(spy).not.toHaveBeenCalled();

    // t = 360 ms -> tick 1
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(spy).toHaveBeenCalledTimes(1);

    // 5 slow intervals (5 * 110 ms = 550 ms) -> ticks 2..6
    act(() => {
      vi.advanceTimersByTime(550);
    });
    expect(spy).toHaveBeenCalledTimes(6);

    // After tick 6, interval accelerates to 55 ms (2 * 55 ms = 110 ms -> ticks 7..8)
    act(() => {
      vi.advanceTimersByTime(110);
    });
    expect(spy).toHaveBeenCalledTimes(8);
    expect(spy).toHaveBeenLastCalledWith(8);

    // Releasing + synthetic click must NOT double-step
    act(() => {
      dispatchPointer(plus, 'pointerup', { clientX: 118, clientY: 118 });
      fireEvent.click(plus, { detail: 1 });
      vi.advanceTimersByTime(500);
    });
    expect(spy).toHaveBeenCalledTimes(8);
    expect(spy).toHaveBeenLastCalledWith(8);
  });

  it('stops cleanly when hitting max or min and allows subsequent taps', () => {
    const spy = vi.fn();
    render(<StepperHarness initial={8} min={6} max={10} onChangeSpy={spy} />);
    const plus = screen.getByRole('button', { name: '+1' }) as HTMLButtonElement;
    const minus = screen.getByRole('button', { name: '−1' }) as HTMLButtonElement;
    mockRect(plus);
    mockRect(minus);

    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360 + 500);
    });
    expect(spy.mock.calls.map((c) => c[0])).toEqual([9, 10]);
    expect(plus.disabled).toBe(true);

    // Hold minus down to min (6)
    spy.mockClear();
    act(() => {
      dispatchPointer(minus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360 + 1000);
    });
    expect(spy.mock.calls.map((c) => c[0])).toEqual([9, 8, 7, 6]);
    expect(minus.disabled).toBe(true);

    // Now + is enabled again: a quick tap should work cleanly
    spy.mockClear();
    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      dispatchPointer(plus, 'pointerup', { clientX: 118, clientY: 118 });
      fireEvent.click(plus, { detail: 1 });
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenLastCalledWith(7);
  });

  it('cancels auto-repeat when sliding outside the button rect (> 4 px tolerance)', () => {
    const spy = vi.fn();
    render(<StepperHarness initial={10} onChangeSpy={spy} />);
    const plus = screen.getByRole('button', { name: '+1' });
    mockRect(plus, { top: 100, left: 100, width: 36, height: 36 });

    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360 + 110);
    });
    expect(spy).toHaveBeenCalledTimes(2);

    // Within 4 px tolerance (left = 100 -> 96 is inside) continues repeating
    act(() => {
      dispatchPointer(window, 'pointermove', { clientX: 97, clientY: 118 });
      vi.advanceTimersByTime(110);
    });
    expect(spy).toHaveBeenCalledTimes(3);

    // Beyond 4 px tolerance (left = 100 -> 95 is outside) stops immediately
    act(() => {
      dispatchPointer(window, 'pointermove', { clientX: 95, clientY: 118 });
      vi.advanceTimersByTime(500);
    });
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('stops on pointercancel, lostpointercapture, and window blur', () => {
    const spy = vi.fn();
    render(<StepperHarness initial={10} onChangeSpy={spy} />);
    const plus = screen.getByRole('button', { name: '+1' });
    mockRect(plus);

    // pointercancel
    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360);
      dispatchPointer(plus, 'pointercancel', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(400);
    });
    expect(spy).toHaveBeenCalledTimes(1);

    // lostpointercapture
    spy.mockClear();
    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360);
      dispatchPointer(plus, 'lostpointercapture', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(400);
    });
    expect(spy).toHaveBeenCalledTimes(1);

    // window blur
    spy.mockClear();
    act(() => {
      dispatchPointer(plus, 'pointerdown', { clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360);
      window.dispatchEvent(new Event('blur'));
      vi.advanceTimersByTime(400);
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('never blocks keyboard activation (click with detail === 0) and suppresses touch contextmenu', () => {
    const spy = vi.fn();
    render(<StepperHarness initial={10} onChangeSpy={spy} />);
    const plus = screen.getByRole('button', { name: '+1' });
    mockRect(plus);

    act(() => {
      dispatchPointer(plus, 'pointerdown', { pointerType: 'touch', clientX: 118, clientY: 118 });
      vi.advanceTimersByTime(360);
    });
    const ctxEvt = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => {
      plus.dispatchEvent(ctxEvt);
    });
    expect(ctxEvt.defaultPrevented).toBe(true);

    act(() => {
      dispatchPointer(plus, 'pointerup', { pointerType: 'touch', clientX: 118, clientY: 118 });
      fireEvent.click(plus, { detail: 0 });
    });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenLastCalledWith(12);
  });
});
