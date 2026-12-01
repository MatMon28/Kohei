import {
  Activity, Dumbbell, Flame, HeartPulse, ListTodo, Music, ShieldCheck, Target, Timer, Zap,
} from 'lucide-react';
import type { PrepIconId } from '../../types';

const ICONS: Record<PrepIconId, typeof Dumbbell> = {
  DUMBBELL: Dumbbell,
  MUSIC: Music,
  FLAME: Flame,
  STRETCH: Activity,
  SHIELD: ShieldCheck,
  HEART_PULSE: HeartPulse,
  TIMER: Timer,
  ZAP: Zap,
  TARGET: Target,
  LIST: ListTodo,
};

export function PrepIcon({ id, size = 18, className }: { id: PrepIconId; size?: number; className?: string }) {
  const Icon = ICONS[id] ?? Dumbbell;
  return <Icon size={size} className={className} />;
}
