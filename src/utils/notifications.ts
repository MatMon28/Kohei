import type { ResolvedMode } from '../types';

export const DEFAULT_NOTIFICATION_ICON = './icons/icon-192.png';
export const NOTIFICATION_BADGE = './icons/notification-badge.png';

/**
 * Returns theme-adapted notification icon & monochrome badge URLs for Web / Service Worker
 * `Notification` calls (`light` -> dark mark; `lite-dark` / `dark` -> light mark).
 */
export function getNotificationIconOptions(mode: ResolvedMode = 'light') {
  return {
    icon: mode === 'light' ? './kohei-icon-light.svg' : './kohei-icon-dark.svg',
    badge: NOTIFICATION_BADGE,
  };
}
