import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePointerReorder } from '../src/utils/usePointerReorder';

afterEach(cleanup);

function ReorderHarness({ initial }: { initial: string[] }) {
  const [items, setItems] = useState(initial);
  const reorder = (from: number, to: number) => {
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };
  const { getHandleProps, registerRow } = usePointerReorder(items.length, reorder);

  return (
    <ol>
      {items.map((id, index) => (
        <li key={id} ref={registerRow(index)} data-testid={`row-${id}`}>
          <button type="button" data-testid={`handle-${id}`} {...getHandleProps(index)}>
            {id}
          </button>
        </li>
      ))}
    </ol>
  );
}

function mockRects(container: HTMLElement) {
  const rows = container.querySelectorAll('li');
  rows.forEach((li, index) => {
    Object.defineProperty(li, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        top: index * 40,
        bottom: (index + 1) * 40,
        height: 40,
        left: 0,
        right: 200,
        width: 200,
        x: 0,
        y: index * 40,
        toJSON: () => ({}),
      }),
    });
  });
}

describe('usePointerReorder', () => {
  it('supports continuous multi-step downward dragging even when lostpointercapture fires on DOM re-insert', () => {
    const { container, getByTestId } = render(<ReorderHarness initial={['A', 'B', 'C', 'D']} />);
    mockRects(container);

    const handleA = getByTestId('handle-A');
    fireEvent.pointerDown(handleA, { pointerId: 1, isPrimary: true, button: 0, clientY: 20 });

    // Move past B midpoint (60) -> swaps A to index 1.
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientY: 70 }));
    });
    // Simulate browser firing lostpointercapture when React re-inserts the moved <li>.
    fireEvent(handleA, new Event('lostpointercapture'));
    mockRects(container);

    // Continue moving past C (100) and D (140) -> swaps A all the way to index 3.
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientY: 110 }));
    });
    mockRects(container);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientY: 150 }));
    });

    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientY: 150 }));
    });

    const order = [...container.querySelectorAll('li')].map((li) => li.textContent?.trim());
    expect(order).toEqual(['B', 'C', 'D', 'A']);
  });

  it('supports continuous multi-step upward dragging', () => {
    const { container, getByTestId } = render(<ReorderHarness initial={['A', 'B', 'C', 'D']} />);
    mockRects(container);

    const handleD = getByTestId('handle-D');
    fireEvent.pointerDown(handleD, { pointerId: 2, isPrimary: true, button: 0, clientY: 140 });

    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 2, clientY: 90 }));
    });
    mockRects(container);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 2, clientY: 50 }));
    });
    mockRects(container);

    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 2, clientY: 10 }));
    });

    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, clientY: 10 }));
    });

    const order = [...container.querySelectorAll('li')].map((li) => li.textContent?.trim());
    expect(order).toEqual(['D', 'A', 'B', 'C']);
  });
});
