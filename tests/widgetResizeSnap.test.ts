import { describe, expect, it } from 'vitest';
import {
  createWidgetResizeDrag,
  resolveWidgetResizeSnap,
  stepWidgetResizeDrag,
} from '../src/utils/widgetResizeSnap';

describe('resolveWidgetResizeSnap', () => {
  it('returns KEEP_HALF with rounded clamped height for normal resize within bounds', () => {
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 265.6,
        startHeight: 240,
        minHeight: 180,
        maxHeight: 520,
        velocityY: 0.1,
        allowFull: true,
      }),
    ).toEqual({ action: 'KEEP_HALF', heightPx: 266 });

    expect(
      resolveWidgetResizeSnap({
        rawHeight: 150,
        startHeight: 200,
        minHeight: 180,
        maxHeight: 520,
        velocityY: -0.2,
        allowFull: true,
      }),
    ).toEqual({ action: 'KEEP_HALF', heightPx: 180 });
  });

  it('returns STRIP when dragged past minHeight - 36', () => {
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 143,
        startHeight: 240,
        minHeight: 180,
        maxHeight: 520,
        velocityY: -0.05,
        allowFull: true,
      }),
    ).toEqual({ action: 'STRIP' });
  });

  it('returns STRIP on fast upward flick with at least 24px upward travel', () => {
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 210,
        startHeight: 240,
        minHeight: 180,
        maxHeight: 520,
        velocityY: -0.8,
        allowFull: true,
      }),
    ).toEqual({ action: 'STRIP' });

    // Insufficient upward travel (< 24px) does not snap to STRIP even with high upward velocity
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 220,
        startHeight: 240,
        minHeight: 180,
        maxHeight: 520,
        velocityY: -0.8,
        allowFull: true,
      }),
    ).toEqual({ action: 'KEEP_HALF', heightPx: 220 });
  });

  it('returns FULL when dragged past maxHeight + 36 or flicked downward when allowFull is true', () => {
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 557,
        startHeight: 300,
        minHeight: 180,
        maxHeight: 520,
        velocityY: 0.1,
        allowFull: true,
      }),
    ).toEqual({ action: 'FULL' });

    expect(
      resolveWidgetResizeSnap({
        rawHeight: 330,
        startHeight: 300,
        minHeight: 180,
        maxHeight: 520,
        velocityY: 0.75,
        allowFull: true,
      }),
    ).toEqual({ action: 'FULL' });
  });

  it('clamps to maxHeight instead of snapping to FULL when allowFull is false (coexist mode)', () => {
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 560,
        startHeight: 300,
        minHeight: 180,
        maxHeight: 480,
        velocityY: 0.2,
        allowFull: false,
      }),
    ).toEqual({ action: 'KEEP_HALF', heightPx: 480 });

    expect(
      resolveWidgetResizeSnap({
        rawHeight: 340,
        startHeight: 300,
        minHeight: 180,
        maxHeight: 480,
        velocityY: 0.9,
        allowFull: false,
      }),
    ).toEqual({ action: 'KEEP_HALF', heightPx: 340 });

    // Coexist mode still allows snapping up to STRIP
    expect(
      resolveWidgetResizeSnap({
        rawHeight: 210,
        startHeight: 250,
        minHeight: 180,
        maxHeight: 480,
        velocityY: -0.8,
        allowFull: false,
      }),
    ).toEqual({ action: 'STRIP' });
  });
});

describe('stepWidgetResizeDrag', () => {
  it('tracks rawHeight, smoothed velocityY, and clamped preview height', () => {
    const drag = createWidgetResizeDrag(240, 240, 520, 100);
    const h1 = stepWidgetResizeDrag(drag, 210, 180, 120);
    expect(h1).toBe(210);
    expect(drag.rawH).toBe(210);
    expect(drag.velocityY).toBeCloseTo((-30 / 20) * 0.6, 5);

    // Overdragging past min clamps preview height to minHeight while preserving rawH
    const h2 = stepWidgetResizeDrag(drag, 120, 180, 150);
    expect(h2).toBe(180);
    expect(drag.rawH).toBe(120);
  });
});
