import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MultiStepKeypadModal } from '../src/components/modals/NumericKeypadModal';
import { en } from '../src/i18n/en';

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    t: en,
    isCoach: false,
  }),
}));

describe('MultiStepKeypadModal', () => {
  it('advances across steps with Next without closing and commits all values on Done', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <MultiStepKeypadModal
        title="Tabata"
        tone="COND"
        initialStepKey="work"
        steps={[
          { key: 'work', label: 'Work (s)', value: 40, suffix: 's', min: 1, max: 600, allowEmpty: false },
          { key: 'rest', label: 'Rest (s)', value: 20, suffix: 's', min: 0, max: 600, allowEmpty: false },
        ]}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    // Replace initial 40 with 45 on step 1
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));

    // Primary button says Next on step 1 and advances without closing
    fireEvent.click(screen.getByRole('button', { name: en.common.next }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    // Replace initial 20 with 15 on step 2
    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));

    // Primary button on final step says Done and commits all values
    const doneButtons = screen.getAllByRole('button', { name: en.common.done });
    fireEvent.click(doneButtons[doneButtons.length - 1]);

    expect(onSave).toHaveBeenCalledWith({ work: 45, rest: 15 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
