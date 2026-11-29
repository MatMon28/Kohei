import { cn } from '../../utils/cn';

/**
 * The bold lowercase `kohei` wordmark (Nunito Black). The "o" is a still ring hanging from its straps.
 * Its ink is `--text-primary`, so it follows the colour mode.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="kohei" className={cn('kh-wordmark', className)}>
      <span aria-hidden="true">k</span>
      <svg viewBox="0 0 60 100" aria-hidden="true" focusable="false">
        <path d="M23.5 31 27 1M36.5 31 33 1" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
        <circle cx="30" cy="53.5" r="16.5" fill="none" stroke="currentColor" strokeWidth="15" />
      </svg>
      <span aria-hidden="true">hei</span>
    </span>
  );
}
