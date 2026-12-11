import type { Apparatus } from '../../types';
import { AddSkillPickerModal } from './AddSkillPickerModal';

/**
 * Visual CoP 2025-2028 Element Selector for one apparatus with group/difficulty filters
 * and instant add/remove from the athlete's working skills list.
 */
export function CopBrowserModal({ apparatus, onClose }: { apparatus: Apparatus; onClose: () => void }) {
  return <AddSkillPickerModal apparatus={apparatus} onClose={onClose} />;
}
