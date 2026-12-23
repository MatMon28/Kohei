// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDialogHost } from '../src/components/common/dialogExit';
import { PageSwiper } from '../src/components/common/PageSwiper';
import { SwipeTabs } from '../src/components/common/SwipeTabs';
import { normalizeSettings } from '../src/context/appStorage';
import { haptic, setHapticsEnabled } from '../src/utils/haptics';
import { applyMotionTokens, getMotionConfig, SPRING } from '../src/utils/spring';

interface MockAnimRecord {
  el: HTMLElement;
  options: KeyframeAnimationOptions | number | undefined;
  anim: Animation;
  cancelSpy: ReturnType<typeof vi.fn>;
}

let animRecords: MockAnimRecord[] = [];
const origAnimate = HTMLElement.prototype.animate;
const origScrollTo = window.scrollTo;

function installAnimateMock() {
  animRecords = [];
  HTMLElement.prototype.animate = function mockAnimate(
    this: HTMLElement,
    _keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: KeyframeAnimationOptions | number,
  ): Animation {
    const cancelSpy = vi.fn();
    let onfinish: ((this: Animation, ev: AnimationPlaybackEvent) => unknown) | null = null;
    let oncancel: ((this: Animation, ev: AnimationPlaybackEvent) => unknown) | null = null;
    const anim = {
      get onfinish() {
        return onfinish;
      },
      set onfinish(fn) {
        onfinish = fn;
      },
      get oncancel() {
        return oncancel;
      },
      set oncancel(fn) {
        oncancel = fn;
      },
      cancel() {
        cancelSpy();
      },
      finish() {
        onfinish?.call(anim, new Event('finish') as AnimationPlaybackEvent);
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      effect: {
        getComputedTiming: () => ({ progress: 0.5 }),
      },
    } as unknown as Animation;
    animRecords.push({ el: this, options, anim, cancelSpy });
    return anim;
  };
}

function dispatchPointer(el: Element, type: string, pointerId: number, clientX: number, clientY: number, timeStamp?: number) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
  Object.defineProperty(ev, 'pointerId', { value: pointerId });
  Object.defineProperty(ev, 'isPrimary', { value: true });
  if (timeStamp !== undefined) {
    Object.defineProperty(ev, 'timeStamp', { value: timeStamp });
  }
  el.dispatchEvent(ev);
}

beforeEach(() => {
  applyMotionTokens('normal');
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  HTMLElement.prototype.animate = origAnimate;
  window.scrollTo = origScrollTo;
  vi.useRealTimers();
  applyMotionTokens('normal');
});

describe('motion tokens and presets', () => {
  it('publishes normal and fast CSS variables and strictly faster durations for fast', () => {
    applyMotionTokens('normal');
    const normal = getMotionConfig();
    const rootStyle = document.documentElement.style;

    expect(document.documentElement.getAttribute('data-motion')).toBe('normal');
    expect(normal.style).toBe('normal');
    expect(SPRING.soft).toEqual(normal.soft);
    expect(rootStyle.getPropertyValue('--dur-surface')).toBe(`${normal.durations.surface}ms`);
    expect(rootStyle.getPropertyValue('--dur-press')).toBe(`${normal.durations.press}ms`);
    expect(rootStyle.getPropertyValue('--ease-soft')).toBe(normal.soft.easing);

    applyMotionTokens('fast');
    const fast = getMotionConfig();

    expect(document.documentElement.getAttribute('data-motion')).toBe('fast');
    expect(fast.style).toBe('fast');
    expect(SPRING.soft).toEqual(fast.soft);
    expect(rootStyle.getPropertyValue('--dur-surface')).toBe(`${fast.durations.surface}ms`);
    expect(rootStyle.getPropertyValue('--dur-dialog')).toBe(`${fast.durations.dialog}ms`);

    const keys = Object.keys(normal.durations) as Array<keyof typeof normal.durations>;
    for (const k of keys) {
      expect(fast.durations[k], `fast duration ${k} should be strictly shorter`).toBeLessThan(normal.durations[k]);
    }
  });

  it('normalizes animationStyle and hapticsEnabled safely in normalizeSettings', () => {
    expect(normalizeSettings({}, 'MAG').animationStyle).toBe('normal');
    expect(normalizeSettings({ animationStyle: 'fast' }, 'MAG').animationStyle).toBe('fast');
    expect(
      normalizeSettings({ animationStyle: 'invalid' as unknown as 'normal' }, 'MAG').animationStyle,
    ).toBe('normal');
    expect(normalizeSettings({}, 'MAG').hapticsEnabled).toBe(true);
    expect(normalizeSettings({ hapticsEnabled: false }, 'MAG').hapticsEnabled).toBe(false);
  });

  it('triggers navigator.vibrate only when haptics are enabled', () => {
    const origVibrate = navigator.vibrate;
    const vibrateSpy = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrateSpy });
    try {
      setHapticsEnabled(true);
      haptic('light');
      expect(vibrateSpy).toHaveBeenCalledTimes(1);

      setHapticsEnabled(false);
      haptic('success');
      expect(vibrateSpy).toHaveBeenCalledTimes(1);
    } finally {
      setHapticsEnabled(true);
      Object.defineProperty(navigator, 'vibrate', { configurable: true, value: origVibrate });
    }
  });
});

describe('interruptible transitions', () => {
  it('cancels an in-flight PageSwiper tab-tap animation when rapidly switching tabs', () => {
    installAnimateMock();
    const onChange = vi.fn();
    const { rerender } = render(
      <PageSwiper
        tabs={['training', 'routines', 'plan']}
        active="training"
        onChange={onChange}
        render={(tab) => <div>Page {tab}</div>}
      />,
    );

    expect(animRecords).toHaveLength(0);

    rerender(
      <PageSwiper
        tabs={['training', 'routines', 'plan']}
        active="routines"
        onChange={onChange}
        render={(tab) => <div>Page {tab}</div>}
      />,
    );

    expect(animRecords).toHaveLength(1);
    const firstAnim = animRecords[0];
    expect(firstAnim.cancelSpy).not.toHaveBeenCalled();

    rerender(
      <PageSwiper
        tabs={['training', 'routines', 'plan']}
        active="plan"
        onChange={onChange}
        render={(tab) => <div>Page {tab}</div>}
      />,
    );

    expect(animRecords).toHaveLength(2);
    expect(firstAnim.cancelSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps SwipeTabs coherent through rapid tab switches and mid-transition drags', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { container, rerender } = render(
      <SwipeTabs
        value="A"
        onChange={onChange}
        label="Tabs"
        options={[
          { value: 'A', label: 'A' },
          { value: 'B', label: 'B' },
          { value: 'C', label: 'C' },
        ]}
        renderPane={(tab) => <div>Pane {tab}</div>}
      />,
    );

    const viewport = container.querySelector('[data-swipe-tabs="true"]') as HTMLElement;
    const rail = container.querySelector('.kh-swipe-tabs-rail') as HTMLElement;
    const panes = Array.from(container.querySelectorAll('.kh-swipe-tabs-pane')) as HTMLElement[];
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(viewport, 'offsetHeight', { configurable: true, value: 120 });
    viewport.getBoundingClientRect = () => ({ width: 360, height: 120, top: 0, left: 0, bottom: 120, right: 360, x: 0, y: 0, toJSON: () => ({}) });
    panes.forEach((p, idx) => {
      Object.defineProperty(p, 'offsetHeight', { configurable: true, value: 100 + idx * 40 });
    });

    rerender(
      <SwipeTabs
        value="B"
        onChange={onChange}
        label="Tabs"
        options={[
          { value: 'A', label: 'A' },
          { value: 'B', label: 'B' },
          { value: 'C', label: 'C' },
        ]}
        renderPane={(tab) => <div>Pane {tab}</div>}
      />,
    );
    expect(panes[0].style.visibility).toBe('');
    expect(panes[1].style.visibility).toBe('');

    rerender(
      <SwipeTabs
        value="C"
        onChange={onChange}
        label="Tabs"
        options={[
          { value: 'A', label: 'A' },
          { value: 'B', label: 'B' },
          { value: 'C', label: 'C' },
        ]}
        renderPane={(tab) => <div>Pane {tab}</div>}
      />,
    );
    expect(panes[0].style.visibility).toBe('');
    expect(panes[1].style.visibility).toBe('');
    expect(panes[2].style.visibility).toBe('');

    // Catch rail mid-transition with pointer drag
    act(() => {
      dispatchPointer(viewport, 'pointerdown', 1, 100, 100, 10);
      dispatchPointer(viewport, 'pointermove', 1, 140, 100, 30);
    });
    expect(rail.getAttribute('data-dragging')).toBe('true');

    // Release without crossing commit threshold -> settles back to C
    act(() => {
      dispatchPointer(viewport, 'pointerup', 1, 115, 100, 60);
    });
    expect(rail.getAttribute('data-dragging')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(getMotionConfig().durations.surface + 60);
    });
    expect(panes[0].style.visibility).toBe('hidden');
    expect(panes[1].style.visibility).toBe('hidden');
    expect(panes[2].style.visibility).toBe('');
  });

  it('scales dialogExit duration for fast vs normal and finishes immediately on pointerdown', () => {
    installAnimateMock();

    const makeOverlay = () => {
      const overlay = document.createElement('div');
      overlay.className = 'kh-dialog-viewport';
      const scrim = document.createElement('div');
      scrim.setAttribute('data-sheet-scrim', '');
      const panel = document.createElement('div');
      panel.setAttribute('data-sheet-panel', '');
      overlay.append(scrim, panel);
      return overlay;
    };

    applyMotionTokens('normal');
    const hostNormal = createDialogHost();
    hostNormal.sync(true);
    const overlayNormal = makeOverlay();
    hostNormal.element.appendChild(overlayNormal);
    hostNormal.element.removeChild(overlayNormal);
    const normalDuration = (animRecords[0]?.options as KeyframeAnimationOptions).duration as number;
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(overlayNormal.isConnected).toBe(false);

    animRecords = [];
    applyMotionTokens('fast');
    const hostFast = createDialogHost();
    hostFast.sync(true);
    const overlayFast = makeOverlay();
    hostFast.element.appendChild(overlayFast);
    hostFast.element.removeChild(overlayFast);
    const fastDuration = (animRecords[0]?.options as KeyframeAnimationOptions).duration as number;

    expect(fastDuration).toBeLessThan(normalDuration);
    expect(overlayFast.isConnected).toBe(true);

    document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(animRecords[0].cancelSpy).toHaveBeenCalled();
    expect(overlayFast.isConnected).toBe(false);
  });

  it('pre-mounts unvisited PageSwiper tabs nearest-first once ready without running hidden effects', () => {
    vi.useFakeTimers();
    const mountOrder: string[] = [];
    const tabs = ['training', 'routines', 'plan', 'stats'] as const;
    const renderTab = (tab: (typeof tabs)[number]) => {
      mountOrder.push(tab);
      return <div>Page {tab}</div>;
    };

    const { container, rerender } = render(
      <PageSwiper
        tabs={[...tabs]}
        active="routines"
        ready={false}
        onChange={vi.fn()}
        render={renderTab}
      />,
    );

    expect(container.querySelectorAll('[data-page]')).toHaveLength(1);
    act(() => { vi.runAllTimers(); });
    expect(container.querySelectorAll('[data-page]')).toHaveLength(1);

    rerender(
      <PageSwiper
        tabs={[...tabs]}
        active="routines"
        ready
        onChange={vi.fn()}
        render={renderTab}
      />,
    );

    // Step 1: immediate neighbour mounted offscreen
    act(() => { vi.advanceTimersByTime(60); });
    expect(Array.from(container.querySelectorAll('[data-page]')).map((el) => el.getAttribute('data-page'))).toEqual([
      'routines',
      'training',
    ]);
    expect(container.querySelector('[data-page="training"]')?.hasAttribute('hidden')).toBe(true);
    expect(container.querySelector('[data-page="training"]')?.hasAttribute('inert')).toBe(true);

    // Remaining tabs mount strictly one per subsequent idle slice
    act(() => { vi.advanceTimersByTime(60); });
    expect(Array.from(container.querySelectorAll('[data-page]')).map((el) => el.getAttribute('data-page'))).toEqual([
      'routines',
      'training',
      'plan',
    ]);
    act(() => { vi.advanceTimersByTime(60); });
    expect(Array.from(container.querySelectorAll('[data-page]')).map((el) => el.getAttribute('data-page'))).toEqual([
      'routines',
      'training',
      'plan',
      'stats',
    ]);
    expect(mountOrder.slice(0, 4)).toEqual(['routines', 'training', 'plan', 'stats']);
  });
});
