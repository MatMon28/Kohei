import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../src/components/common/Modal';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { FocusProvider } from '../src/context/FocusContext';
import { scheduleExpandScroll, scheduleScrollToBlockFocus } from '../src/utils/scrollToTile';
import { useHideOnScroll } from '../src/utils/useHideOnScroll';

function ScrollProbe() {
  const hidden = useHideOnScroll();
  return <div data-testid="probe" data-hidden={hidden ? 'true' : 'false'} />;
}

describe('scroll chrome and synchronized expand scrolling', () => {
  const originalRaf = window.requestAnimationFrame;
  const originalCaf = window.cancelAnimationFrame;
  const originalNow = performance.now.bind(performance);
  let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
  let nextRafId = 1;
  let nowMs = 1000;

  const flushRaf = (stepMs = 16) => {
    nowMs += stepMs;
    const batch = rafQueue;
    rafQueue = [];
    for (const item of batch) {
      item.cb(nowMs);
    }
  };

  beforeEach(() => {
    rafQueue = [];
    nextRafId = 1;
    nowMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = ((id: number) => {
      rafQueue = rafQueue.filter((item) => item.id !== id);
    }) as typeof window.cancelAnimationFrame;
    document.documentElement.dataset.motion = 'normal';
  });

  afterEach(() => {
    window.requestAnimationFrame = originalRaf;
    window.cancelAnimationFrame = originalCaf;
    vi.restoreAllMocks();
    performance.now = originalNow;
    document.body.innerHTML = '';
  });

  it('useHideOnScroll hides on downward scroll and reliably reappears near/at/past the bottom', () => {
    const docEl = document.documentElement;
    let scrollYVal = 0;
    Object.defineProperty(docEl, 'scrollHeight', { configurable: true, get: () => 2000 });
    Object.defineProperty(docEl, 'clientHeight', { configurable: true, get: () => 800 });
    Object.defineProperty(docEl, 'scrollTop', { configurable: true, get: () => scrollYVal });
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollYVal });

    render(<ScrollProbe />);
    const probe = screen.getByTestId('probe');
    expect(probe.dataset.hidden).toBe('false');

    const scrollTo = (y: number, eventName: 'scroll' | 'scrollend' = 'scroll') => {
      scrollYVal = y;
      act(() => {
        window.dispatchEvent(new Event(eventName));
        flushRaf();
      });
    };

    // Scroll down into the middle -> hides
    scrollTo(120);
    scrollTo(160);
    expect(probe.dataset.hidden).toBe('true');

    // Overshoot past maxY (1200) -> still reveals at the bottom instead of bailing out early
    scrollTo(1203.5);
    expect(probe.dataset.hidden).toBe('false');

    // Scroll back up to middle, hide again, then stop within bottom margin (maxY - 30 = 1170)
    scrollTo(400);
    scrollTo(440);
    expect(probe.dataset.hidden).toBe('true');
    scrollTo(1170);
    expect(probe.dataset.hidden).toBe('false');

    // Hide again and verify scrollend reveals when already within bottom threshold
    scrollTo(500);
    scrollTo(540);
    expect(probe.dataset.hidden).toBe('true');
    scrollYVal = 1190;
    act(() => {
      window.dispatchEvent(new Event('scrollend'));
      flushRaf();
    });
    expect(probe.dataset.hidden).toBe('false');
  });

  it('Modal hideHeaderOnScroll uses flush sticky container, hides on scroll down, and reappears at bottom', () => {
    const state = emptyState();
    render(
      <AppProvider initial={state}>
        <FocusProvider>
          <Modal title="Settings" tall hideHeaderOnScroll onClose={() => {}}>
            <div>Body content</div>
          </Modal>
        </FocusProvider>
      </AppProvider>,
    );

    const scroller = document.querySelector<HTMLElement>('[data-dialog-scroll]')!;
    const header = document.querySelector<HTMLElement>('[data-dialog-header]')!;
    const inner = document.querySelector<HTMLElement>('.kh-dialog-body-inner')!;
    expect(scroller.dataset.stickyHeader).toBe('true');
    expect(inner).toBeTruthy();
    expect(header.className).not.toContain('-mt-');
    expect(header.dataset.hidden).toBeUndefined();

    let topVal = 0;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 1500 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 700 });
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => topVal,
      set: (v: number) => { topVal = v; },
    });

    const scrollModal = (y: number) => {
      topVal = y;
      act(() => {
        scroller.dispatchEvent(new Event('scroll'));
        flushRaf();
      });
    };

    scrollModal(120);
    scrollModal(160);
    expect(header.dataset.hidden).toBe('true');

    // Reaching near bottom (maxY = 800, within 32px) reveals the header
    scrollModal(780);
    expect(header.dataset.hidden).toBeUndefined();
  });

  it('scheduleScrollToBlockFocus animates immediately in sync with expansion and aligns tall Settings sections near the top', () => {
    const scroller = document.createElement('div');
    scroller.setAttribute('data-dialog-scroll', '');
    let scrollTopVal = 0;
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      get: () => scrollTopVal,
      set: (v: number) => { scrollTopVal = v; },
    });
    scroller.getBoundingClientRect = () => ({
      top: 100, bottom: 785, left: 0, right: 390, width: 390, height: 685, x: 0, y: 100, toJSON: () => ({}),
    });

    const header = document.createElement('header');
    header.setAttribute('data-dialog-header', '');
    header.getBoundingClientRect = () => ({
      top: 100, bottom: 165, left: 0, right: 390, width: 390, height: 65, x: 0, y: 100, toJSON: () => ({}),
    });
    scroller.appendChild(header);

    const section = document.createElement('section');
    const collapse = document.createElement('div');
    collapse.className = 'kh-collapse';
    collapse.setAttribute('data-open', 'true');
    const collapseInner = document.createElement('div');
    Object.defineProperty(collapseInner, 'scrollHeight', { configurable: true, get: () => 600 });
    Object.defineProperty(collapseInner, 'clientHeight', { configurable: true, get: () => 0 });
    collapse.appendChild(collapseInner);
    section.appendChild(collapse);
    scroller.appendChild(section);
    document.body.appendChild(scroller);

    // Section starts 300px below scroller top (elRect.top = 100 + 300 - scrollTopVal)
    section.getBoundingClientRect = () => ({
      top: 400 - scrollTopVal,
      bottom: 460 - scrollTopVal,
      left: 0,
      right: 390,
      width: 390,
      height: 60,
      x: 0,
      y: 400 - scrollTopVal,
      toJSON: () => ({}),
    });
    section.getClientRects = () => ({ length: 1 } as DOMRectList);

    const cancel = scheduleScrollToBlockFocus(() => section, { align: 'top' });

    // Frame 1 starts immediately (no 275ms delay)
    flushRaf(16);
    expect(scrollTopVal).toBe(0);

    // Mid-expansion (~130ms): already halfway to target!
    flushRaf(130);
    // Expected target: topSafe = 65 + 8 = 73; predictedHeight = 60 + 600 = 660;
    // fitOffset = 685 - 14 - 660 = 11 -> clamped to topSafe = 73 -> desiredTop = 300 - 73 = 227
    expect(scrollTopVal).toBeGreaterThan(90);
    expect(scrollTopVal).toBeLessThan(227);

    // By 260ms (right as 240ms CSS expansion completes): lands on exact top-aligned position (227)
    flushRaf(140);
    expect(Math.round(scrollTopVal)).toBe(227);

    cancel();
  });

  it('scheduleExpandScroll skips scrolling when multiple disclosures open in the same microtask', async () => {
    const el1 = document.createElement('div');
    const el2 = document.createElement('div');
    document.body.append(el1, el2);
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    const c1 = scheduleExpandScroll(() => el1);
    const c2 = scheduleExpandScroll(() => el2);
    await Promise.resolve();
    flushRaf(16);
    flushRaf(300);

    expect(spy).not.toHaveBeenCalled();
    c1();
    c2();
  });
});
