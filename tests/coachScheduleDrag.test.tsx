import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCoachScheduleDrag } from '../src/utils/useCoachScheduleDrag';

function TestScheduleHarness({ onDrop = vi.fn() }: { onDrop?: () => void }) {
  const drag = useCoachScheduleDrag(onDrop);
  const source = { groupId: 'grp_1', sessionId: 'sess_1', blockId: 'blk_1', index: 0 };
  return (
    <div ref={drag.registerGroupDropZone('grp_1', 'sess_1')}>
      <div
        id="block-1"
        ref={drag.registerBlockEl('grp_1', 'blk_1')}
        data-schedule-block="blk_1"
        className="relative h-full"
      >
        <button type="button" data-drag-handle="true" {...drag.getHandleProps(source)}>
          Handle
        </button>
        <button type="button" data-tone="FX" className="kh-tile h-full">
          FX
        </button>
      </div>
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.documentElement.classList.remove('kh-schedule-dragging');
});

describe('useCoachScheduleDrag floating ghost', () => {
  it('mounts a fixed, tone-matched ghost without relative/h-full utility overrides and cleans it up on drop', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const { container } = render(<TestScheduleHarness />);
    const sourceEl = container.querySelector<HTMLElement>('[data-schedule-block="blk_1"]')!;
    const handle = container.querySelector<HTMLElement>('[data-drag-handle="true"]')!;

    vi.spyOn(sourceEl, 'getBoundingClientRect').mockReturnValue({
      x: 40,
      y: 120,
      left: 40,
      top: 120,
      right: 200,
      bottom: 200,
      width: 160,
      height: 80,
      toJSON: () => ({}),
    } as DOMRect);

    act(() => {
      fireEvent.pointerDown(handle, { pointerId: 1, button: 0, isPrimary: true, clientX: 50, clientY: 130 });
    });

    const ghost = document.body.querySelector<HTMLElement>('.kh-schedule-drag-ghost');
    expect(ghost).not.toBeNull();
    expect(ghost?.parentElement).toBe(document.body);
    expect(ghost?.classList.contains('relative')).toBe(false);
    expect(ghost?.classList.contains('h-full')).toBe(false);
    expect(ghost?.style.position).toBe('fixed');
    expect(ghost?.style.left).toBe('0px');
    expect(ghost?.style.top).toBe('0px');
    expect(ghost?.style.width).toBe('160px');
    expect(ghost?.style.height).toBe('80px');
    expect(ghost?.style.transition).toBe('none');
    expect(ghost?.getAttribute('data-tone')).toBe('FX');
    expect(ghost?.getAttribute('aria-hidden')).toBe('true');
    expect(ghost?.hasAttribute('id')).toBe(false);
    expect(ghost?.hasAttribute('data-schedule-block')).toBe(false);
    expect(ghost?.style.transform).toBe('translate3d(40px, 120px, 0px) scale(1.02)');
    expect(sourceEl.style.opacity).toBe('0.2');

    act(() => {
      fireEvent.pointerMove(window, { pointerId: 1, clientX: 110, clientY: 230 });
      const nextTick = rafCallbacks.shift();
      nextTick?.(16);
    });

    expect(ghost?.style.transform).toBe('translate3d(100px, 220px, 0px) scale(1.02)');

    act(() => {
      fireEvent.pointerUp(window, { pointerId: 1 });
    });

    expect(document.body.querySelector('.kh-schedule-drag-ghost')).toBeNull();
    expect(sourceEl.style.opacity).toBe('');
    expect(document.documentElement.classList.contains('kh-schedule-dragging')).toBe(false);
  });
});
