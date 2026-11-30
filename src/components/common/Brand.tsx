import { cn } from '../../utils/cn';

/**
 * The `kohei` wordmark, rendered from the transparent light/dark SVG brand assets
 * and toggled via `html[data-mode]` in `src/styles/chrome.css`.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="kohei" className={cn('kh-wordmark', className)}>
      <img src="./kohei-logo-light.svg" alt="" width={640} height={240} className="kh-logo-light h-full w-auto" aria-hidden="true" />
      <img src="./kohei-logo-dark.svg" alt="" width={640} height={240} className="kh-logo-dark h-full w-auto" aria-hidden="true" />
    </span>
  );
}
