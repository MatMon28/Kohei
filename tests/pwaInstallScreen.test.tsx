import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PreviewSpotlightController } from '../src/components/onboarding/PreviewSpotlightController';
import { PwaInstallScreen } from '../src/components/onboarding/PwaInstallScreen';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';
import { buildPreviewState, PREVIEW_COP_ROUTINE_ID } from '../src/data/previewState';
import { buildPreviewUrl, parsePreviewConfig } from '../src/utils/previewMode';

function renderLanding(onContinue = vi.fn(), onLanguageChange = vi.fn()) {
  return render(
    <AppProvider initial={emptyState()} ephemeral>
      <PwaInstallScreen
        language="en"
        onLanguageChange={onLanguageChange}
        onContinue={onContinue}
      />
    </AppProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('PwaInstallScreen pre-install presentation & live real-app frames', () => {
  it('opens the InstallGuideModal from the hero CTA and switches device tabs', () => {
    renderLanding();
    fireEvent.click(screen.getAllByRole('button', { name: 'Install Kohei' })[0]);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Add Kohei to your phone')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('tab', { name: 'iPhone & iPad' }));
    expect(within(dialog).getByText('Open this page in Safari')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('tab', { name: 'Android' }));
    expect(within(dialog).getByText('Open the ⋮ menu')).toBeTruthy();
  });

  it('embeds the real Kohei app in isolated frames, advances to simple Full view, and syncs live via postMessage', () => {
    renderLanding();
    const trainingArticle = document.getElementById('landing-gym-training');
    expect(trainingArticle).toBeTruthy();
    const section = within(trainingArticle!);

    const iframe = trainingArticle!.querySelector('iframe');
    expect(iframe).toBeTruthy();
    expect(iframe?.getAttribute('src')).toContain('?preview=g-train');

    const postMessageSpy = vi.fn();
    Object.defineProperty(iframe!, 'contentWindow', {
      value: { postMessage: postMessageSpy },
      configurable: true,
    });
    fireEvent.load(iframe!);
    expect(postMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'kh-preview-sync',
        lang: 'en',
        mode: 'light',
        discipline: 'MAG',
        program: 'COP',
        slide: 0,
      }),
      window.location.origin,
    );

    // Advance 3 times to reach the simple Full view slide and replay highlights
    const nextBtn = section.getByRole('button', { name: 'Next point' });
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    expect(section.getByText('Full view')).toBeTruthy();
    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'kh-preview-sync', slide: 3 }),
      window.location.origin,
    );

    // Switch MAG -> WAG and verify live postMessage sync
    fireEvent.click(screen.getByRole('button', { name: 'WAG' }));
    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'kh-preview-sync', discipline: 'WAG' }),
      window.location.origin,
    );

    // Switch program on Routines & Automatic D-Score section and verify sync
    const dScoreArticle = document.getElementById('landing-gym-dscore')!;
    fireEvent.click(within(dScoreArticle).getByRole('button', { name: 'FGI Silver' }));
    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'kh-preview-sync', program: 'FGI_SILVER' }),
      window.location.origin,
    );

    // Replay highlights returns to slide 0
    fireEvent.click(section.getByRole('button', { name: 'Highlights' }));
    expect(postMessageSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'kh-preview-sync', slide: 0 }),
      window.location.origin,
    );
  });

  it('switches to Coach mode and mounts real Coach preview frames', () => {
    renderLanding();
    fireEvent.click(screen.getByRole('tab', { name: 'Coach' }));

    const sessionArticle = document.getElementById('landing-coach-session');
    expect(sessionArticle).toBeTruthy();
    const iframe = sessionArticle!.querySelector('iframe');
    expect(iframe?.getAttribute('src')).toContain('?preview=c-session');
    expect(document.getElementById('landing-coach-schedule')).toBeTruthy();
    expect(document.getElementById('landing-coach-music')).toBeTruthy();
    expect(document.getElementById('landing-coach-groups')).toBeTruthy();
  });

  it('calls onContinue when clicking Continue to Kohei', () => {
    const onContinue = vi.fn();
    renderLanding(onContinue);
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Kohei' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});

describe('previewMode URL codec & isolated buildPreviewState', () => {
  it('round-trips preview URL parameters safely', () => {
    const url = buildPreviewUrl({
      section: 'g-dscore',
      lang: 'it',
      mode: 'dark',
      discipline: 'WAG',
      program: 'FGI_SILVER',
      slide: 2,
    });
    const parsed = parsePreviewConfig(url.slice(url.indexOf('?')));
    expect(parsed).toEqual({
      section: 'g-dscore',
      lang: 'it',
      mode: 'dark',
      discipline: 'WAG',
      program: 'FGI_SILVER',
      slide: 2,
    });
    expect(parsePreviewConfig('')).toBeNull();
    expect(parsePreviewConfig('?preview=unknown')).toBeNull();
  });

  it('builds complete Gymnast (COP & FGI Silver) and Coach preview states in memory', async () => {
    const gymCop = await buildPreviewState({
      section: 'g-dscore',
      lang: 'en',
      mode: 'light',
      discipline: 'MAG',
      program: 'COP',
      slide: 0,
    });
    expect(gymCop.profile?.role).toBe('GYMNAST');
    expect(gymCop.profile?.regionalProgram).toBe('NONE');
    expect(gymCop.routines.some((r) => r.id === PREVIEW_COP_ROUTINE_ID)).toBe(true);
    expect(gymCop.routineAttempts.length).toBeGreaterThan(0);

    const gymSilver = await buildPreviewState({
      section: 'g-dscore',
      lang: 'it',
      mode: 'dark',
      discipline: 'WAG',
      program: 'FGI_SILVER',
      slide: 0,
    });
    expect(gymSilver.profile?.regionalProgram).toBe('FGI');
    expect(gymSilver.profile?.track).toBe('SILVER');
    expect(gymSilver.profile?.silverLevel).toBe('LC_BASE');
    expect(gymSilver.settings.colorMode).toBe('dark');

    const coachState = await buildPreviewState({
      section: 'c-session',
      lang: 'en',
      mode: 'light',
      discipline: 'MAG',
      program: 'COP',
      slide: 0,
    });
    expect(coachState.profile?.role).toBe('COACH');
    expect(coachState.coachGroups.length).toBeGreaterThan(0);
    expect(coachState.coachMusicTracks.length).toBeGreaterThan(0);
  });

  it('reveals LandingAppFrame and re-syncs when kh-preview-ready arrives after onLoad', () => {
    renderLanding();
    const trainingArticle = document.getElementById('landing-gym-training')!;
    const iframe = trainingArticle.querySelector('iframe')!;
    const postMessageSpy = vi.fn();
    const fakeWindow = { postMessage: postMessageSpy } as unknown as Window;
    Object.defineProperty(iframe, 'contentWindow', { value: fakeWindow, configurable: true });

    fireEvent.load(iframe);
    expect(iframe.getAttribute('data-ready')).toBe('false');
    const callsAfterLoad = postMessageSpy.mock.calls.length;
    expect(callsAfterLoad).toBeGreaterThan(0);

    fireEvent(window, new MessageEvent('message', {
      origin: window.location.origin,
      source: fakeWindow,
      data: { type: 'kh-preview-ready', section: 'g-train' },
    }));

    expect(iframe.getAttribute('data-ready')).toBe('true');
    expect(postMessageSpy.mock.calls.length).toBeGreaterThan(callsAfterLoad);
  });

  it('tracks spotlight targets without self-triggering MutationObserver loops', async () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);

    const dock = document.createElement('div');
    dock.className = 'kh-dock';
    dock.getBoundingClientRect = () => ({
      left: 40,
      top: 500,
      right: 350,
      bottom: 560,
      width: 310,
      height: 60,
      x: 40,
      y: 500,
      toJSON: () => ({}),
    });
    document.body.appendChild(dock);

    const view = render(
      <AppProvider initial={emptyState()} ephemeral>
        <PreviewSpotlightController
          initial={{
            section: 'g-train',
            lang: 'en',
            mode: 'light',
            discipline: 'MAG',
            program: 'COP',
            slide: 0,
          }}
        />
      </AppProvider>,
    );

    try {
      expect(rafCallbacks.length).toBe(1);
      // Advance past the 850ms settle window so the initial tick settles in a single frame.
      now = 1000;
      const firstTick = rafCallbacks.shift()!;
      act(() => { firstTick(1000); });

      const layer = document.body.querySelector<HTMLElement>('.kh-preview-spotlight-layer')!;
      const ring = layer.querySelector<HTMLElement>('.kh-preview-ring')!;
      expect(layer.style.opacity).toBe('1');
      expect(ring.style.width).toBe('318px');
      expect(ring.style.height).toBe('68px');

      // Flush MutationObserver microtasks triggered by writing styles/attributes on the overlay itself.
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      // Overlay's own DOM mutations must NOT re-trigger MutationObserver / scheduleSync.
      expect(rafSpy).toHaveBeenCalledTimes(1);
      expect(rafCallbacks.length).toBe(0);
    } finally {
      view.unmount();
      dock.remove();
    }
  });
});
