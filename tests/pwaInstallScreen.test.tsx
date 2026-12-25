import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PwaInstallScreen } from '../src/components/onboarding/PwaInstallScreen';
import { AppProvider } from '../src/context/AppContext';
import { emptyState } from '../src/context/appStorage';

function renderLanding(onContinue = vi.fn(), onLanguageChange = vi.fn()) {
  return render(
    <AppProvider initial={emptyState()}>
      <PwaInstallScreen
        language="en"
        onLanguageChange={onLanguageChange}
        onContinue={onContinue}
      />
    </AppProvider>,
  );
}

describe('PwaInstallScreen pre-install presentation & install sheet', () => {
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

  it('steps through highlights to full view and recalculates D-Score when switching program', () => {
    renderLanding();
    const dScoreArticle = document.getElementById('landing-gym-dscore');
    expect(dScoreArticle).toBeTruthy();
    const section = within(dScoreArticle!);

    // Initial FIG CoP MAG Floor D-Score: DV 1.10 + EG 2.00 + CV 0.10 = 3.20
    expect(section.getByText('3.20')).toBeTruthy();

    // Switch to FGI Silver -> DV capped at 1.00 + EG 1.50 + CV 0.10 = 2.60
    fireEvent.click(section.getByRole('button', { name: 'FGI Silver' }));
    expect(section.getByText('2.60')).toBeTruthy();

    // Advance 3 times to reach the simple Full view state (all spot zones free)
    const nextBtn = section.getByRole('button', { name: 'Next point' });
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    fireEvent.click(nextBtn);
    expect(section.getByText('Full view')).toBeTruthy();
    expect(dScoreArticle!.querySelectorAll('[data-spot-state="dim"]').length).toBe(0);
  });

  it('switches to Coach mode and supports live attendance cycling and time shifting', () => {
    renderLanding();
    fireEvent.click(screen.getByRole('tab', { name: 'Coach' }));

    const sessionArticle = document.getElementById('landing-coach-session')!;
    const presentButtons = within(sessionArticle).getAllByRole('button', { name: 'Present' });
    fireEvent.click(presentButtons[0]);
    expect(within(sessionArticle).getByRole('button', { name: 'Absent' })).toBeTruthy();

    const schedArticle = document.getElementById('landing-coach-schedule')!;
    fireEvent.click(within(schedArticle).getByRole('button', { name: '+15m' }));
    expect(within(schedArticle).getByText('16:15–16:45')).toBeTruthy();
  });

  it('calls onContinue when clicking Continue to Kohei', () => {
    const onContinue = vi.fn();
    renderLanding(onContinue);
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Kohei' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
