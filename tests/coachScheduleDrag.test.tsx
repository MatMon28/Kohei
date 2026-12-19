import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCoachScheduleDrag, type ScheduleDragSource, type ScheduleDropTarget } from '../src/utils/useCoachScheduleDrag';

function mockRect(el: Element, rect: { left: number; top: number; width: number; height: number }) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: rect.left,
    y: rect.top,
    left: rect.left,
    top: rect.top,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    width: rect.width,
    height: rect.height,
    toJSON: () => ({}),
  } as DOMRect);
}

function TestScheduleHarness({ onDrop = vi.fn() }: { onDrop?: (s: ScheduleDragSource, t: ScheduleDropTarget) => void }) {
  const drag = useCoachScheduleDrag(onDrop);
  const g1Blocks: ScheduleDragSource[] = [
    { groupId: 'grp_1', sessionId: 'sess_1', blockId: 'blk_1', index: 0 },
    { groupId: 'grp_1', sessionId: 'sess_1', blockId: 'blk_2', index: 1 },
  ];
  const g2Blocks: ScheduleDragSource[] = [
    { groupId: 'grp_2', sessionId: 'sess_2', blockId: 'blk_3', index: 0 },
  ];
  return (
    <div>
      <div data-testid="zone-1" ref={drag.registerGroupDropZone('grp_1', 'sess_1')}>
        {g1Blocks.map((src) => (
          <div
            key={src.blockId}
            id={src.blockId}
            ref={drag.registerBlockEl(src.groupId, src.blockId)}
            data-schedule-block={src.blockId}
            className="relative h-full"
          >
            <button type="button" data-drag-handle={src.blockId} {...drag.getHandleProps(src)}>
              Handle {src.blockId}
            </button>
            <button type="button" data-tone="FX" className="kh-tile h-full">
              {src.blockId}
            </button>
          </div>
        ))}
      </div>
      <div data-testid="zone-2" ref={drag.registerGroupDropZone('grp_2', 'sess_2')}>
        {g2Blocks.map((src) => (
          <div
            key={src.blockId}
            id={src.blockId}
            ref={drag.registerBlockEl(src.groupId, src.blockId)}
            data-schedule-block={src.blockId}
          >
            <button type="button" data-drag-handle={src.blockId} {...drag.getHandleProps(src)}>
              Handle {src.blockId}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.documentElement.classList.remove('kh-schedule-dragging');
});

describe('useCoachScheduleDrag', () => {
  it('mounts a fixed tone-matched ghost without relative/h-full overrides and cleans it up on pointerup', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const onDrop = vi.fn();
    const { container } = render(<TestScheduleHarness onDrop={onDrop} />);
    const sourceEl = container.querySelector<HTMLElement>('[data-schedule-block="blk_1"]')!;
    const handle = container.querySelector<HTMLElement>('[data-drag-handle="blk_1"]')!;

    mockRect(sourceEl, { left: 40, top: 120, width: 160, height: 80 });

    act(() => {
      fireEvent.pointerDown(handle, { pointerId: 1, button: 0, isPrimary: true, clientX: 50, clientY: 130 });
    });

    const ghost = document.body.querySelector<HTMLElement>('.kh-schedule-drag-ghost');
    expect(ghost).not.toBeNull();
    expect(ghost?.parentElement).toBe(document.body);
    expect(ghost?.classList.contains('relative')).toBe(false);
    expect(ghost?.classList.contains('h-full')).toBe(false);
    expect(ghost?.style.position).toBe('fixed');
    expect(ghost?.style.width).toBe('160px');
    expect(ghost?.style.height).toBe('80px');
    expect(ghost?.getAttribute('data-tone')).toBe('FX');
    expect(ghost?.getAttribute('aria-hidden')).toBe('true');
    expect(ghost?.hasAttribute('id')).toBe(false);
    expect(ghost?.style.transform).toBe('translate3d(40px, 120px, 0px) scale(1.02)');
    expect(sourceEl.style.opacity).toBe('0.2');

    act(() => {
      fireEvent.pointerMove(window, { pointerId: 1, clientX: 110, clientY: 230 });
      rafCallbacks.shift()?.(16);
    });
    expect(ghost?.style.transform).toBe('translate3d(100px, 220px, 0px) scale(1.02)');

    act(() => {
      fireEvent.pointerUp(window, { pointerId: 1 });
    });

    expect(document.body.querySelector('.kh-schedule-drag-ghost')).toBeNull();
    expect(sourceEl.style.opacity).toBe('');
    expect(document.documentElement.classList.contains('kh-schedule-dragging')).toBe(false);
  });

  it('commits same-group downward reorder with index adjustment, suppresses no-op drops, supports cross-group drops, and aborts on pointercancel', () => {
    const onDrop = vi.fn();
    const { container, getByTestId } = render(<TestScheduleHarness onDrop={onDrop} />);

    const zone1 = getByTestId('zone-1');
    const zone2 = getByTestId('zone-2');
    const blk1 = container.querySelector<HTMLElement>('[data-schedule-block="blk_1"]')!;
    const blk2 = container.querySelector<HTMLElement>('[data-schedule-block="blk_2"]')!;
    const blk3 = container.querySelector<HTMLElement>('[data-schedule-block="blk_3"]')!;
    const handle1 = container.querySelector<HTMLElement>('[data-drag-handle="blk_1"]')!;

    mockRect(zone1, { left: 0, top: 0, width: 200, height: 220 });
    mockRect(blk1, { left: 0, top: 0, width: 200, height: 100 });
    mockRect(blk2, { left: 0, top: 110, width: 200, height: 100 });
    mockRect(zone2, { left: 220, top: 0, width: 200, height: 220 });
    mockRect(blk3, { left: 220, top: 0, width: 200, height: 100 });

    // 1. No-op drop at original top slot (index 0) -> onDrop NOT called
    act(() => {
      fireEvent.pointerDown(handle1, { pointerId: 1, button: 0, isPrimary: true, clientX: 50, clientY: 20 });
      fireEvent.pointerMove(window, { pointerId: 1, clientX: 50, clientY: 25 });
      fireEvent.pointerUp(window, { pointerId: 1 });
    });
    expect(onDrop).not.toHaveBeenCalled();

    // 2. Same-group downward drop past blk2 midpoint (raw insertion index 2 -> adjusted toIndex 1)
    act(() => {
      fireEvent.pointerDown(handle1, { pointerId: 2, button: 0, isPrimary: true, clientX: 50, clientY: 20 });
      fireEvent.pointerMove(window, { pointerId: 2, clientX: 50, clientY: 190 });
      fireEvent.pointerUp(window, { pointerId: 2 });
    });
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenLastCalledWith(
      { groupId: 'grp_1', sessionId: 'sess_1', blockId: 'blk_1', index: 0 },
      { groupId: 'grp_1', sessionId: 'sess_1', index: 1 },
    );

    // 3. Cross-group drop onto zone2 past blk3 midpoint -> index 1 on grp_2
    act(() => {
      fireEvent.pointerDown(handle1, { pointerId: 3, button: 0, isPrimary: true, clientX: 50, clientY: 20 });
      fireEvent.pointerMove(window, { pointerId: 3, clientX: 300, clientY: 80 });
      fireEvent.pointerUp(window, { pointerId: 3 });
    });
    expect(onDrop).toHaveBeenCalledTimes(2);
    expect(onDrop).toHaveBeenLastCalledWith(
      { groupId: 'grp_1', sessionId: 'sess_1', blockId: 'blk_1', index: 0 },
      { groupId: 'grp_2', sessionId: 'sess_2', index: 1 },
    );

    // 4. pointercancel aborts drag cleanly without calling onDrop again
    act(() => {
      fireEvent.pointerDown(handle1, { pointerId: 4, button: 0, isPrimary: true, clientX: 50, clientY: 20 });
      fireEvent.pointerMove(window, { pointerId: 4, clientX: 300, clientY: 80 });
      fireEvent.pointerCancel(window, { pointerId: 4 });
    });
    expect(onDrop).toHaveBeenCalledTimes(2);
    expect(document.body.querySelector('.kh-schedule-drag-ghost')).toBeNull();
  });
});
