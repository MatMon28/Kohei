import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { emptyState } from './context/appStorage';
import { readBootCache } from './storage/bootCache';
import { loadState } from './storage/repository';
import { loadCopCatalog } from './data/copCatalog';
import { isAndroidApp } from './utils/android';
import { initPwaInstall } from './utils/pwaInstall';
import { applyMotionTokens } from './utils/spring';

applyMotionTokens(readBootCache().animationStyle);
initPwaInstall();

// Browser builds cache the app shell for offline reloads. The Android build uses its bundled assets instead.
if (import.meta.env.PROD && import.meta.env.VITE_ANDROID_RELEASE !== 'true' && !isAndroidApp() &&
    'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./offline-worker.js').catch(() => {
      console.warn('Offline browser caching is unavailable.');
    });
  });
}

function dismissSplash(): void {
  const splash = document.getElementById('kh-splash');
  if (!splash) return;
  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    splash.remove();
  };
  splash.addEventListener('transitionend', cleanup, { once: true });
  setTimeout(cleanup, readBootCache().animationStyle === 'fast' ? 140 : 220);
  splash.style.opacity = '0';
}

// The diary is read from IndexedDB before the first render, so the provider starts with the real state
// (no onboarding flash for a returning athlete). The pre-paint script in index.html already set the colours.
void loadState()
  .then((initial) => {
    if (initial.profile?.role !== 'COACH') {
      void loadCopCatalog(initial.profile?.discipline ?? 'MAG');
    }
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary scope="root"><App initial={initial} /></ErrorBoundary>
      </StrictMode>,
    );
    requestAnimationFrame(() => requestAnimationFrame(dismissSplash));
  })
  .catch((err) => {
    console.error('Failed to boot Kohei:', err);
    dismissSplash();
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary scope="root"><App initial={emptyState(readBootCache())} /></ErrorBoundary>
      </StrictMode>,
    );
  });
