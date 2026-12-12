import { useEffect, useState } from 'react';
import { nowMinutesOf } from './coachSchedule';

/** Tracks current time-of-day in minutes, polling every 30s only while `active` is true. */
export function useNowMinutes(active: boolean): number {
  const [nowMinutes, setNowMinutes] = useState(() => nowMinutesOf());

  useEffect(() => {
    if (!active) return;
    const immediateId = window.setTimeout(() => setNowMinutes(nowMinutesOf()), 0);
    const intervalId = window.setInterval(() => setNowMinutes(nowMinutesOf()), 30_000);
    return () => {
      window.clearTimeout(immediateId);
      window.clearInterval(intervalId);
    };
  }, [active]);

  return nowMinutes;
}
