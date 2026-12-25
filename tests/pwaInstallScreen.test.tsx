import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
});
