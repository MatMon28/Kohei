import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App, { loadCoachTabs } from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { readBootCache } from './storage/bootCache';
import { buildEmergencyBackup } from './storage/emergencyBackup';
import { loadStateDetailed } from './storage/repository';
import { loadCopCatalog } from './data/copCatalog';
import { loadFgiCatalogs } from './data/fgiCatalogLoader';
import { loadLocale } from './i18n/loader';
import { isAndroidApp } from './utils/android';
import { saveLocalFile } from './utils/fileExport';
import { isCoachPreviewSection, parsePreviewConfig } from './utils/previewMode';
import { initPwaInstall } from './utils/pwaInstall';
import { applyMotionTokens } from './utils/spring';

const previewConfig = parsePreviewConfig();
applyMotionTokens(previewConfig ? 'normal' : readBootCache().animationStyle);
if (!previewConfig) initPwaInstall();

// Browser builds cache the app shell for offline reloads. The Android build uses its bundled assets instead.
if (!previewConfig && import.meta.env.PROD && import.meta.env.VITE_ANDROID_RELEASE !== 'true' && !isAndroidApp() &&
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

function StorageRecoveryScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const isIt = readBootCache().language === 'it';
  const exportBackup = async () => {
    try {
      const backup = await buildEmergencyBackup();
      await saveLocalFile(backup.json, backup.filename);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas p-4">
      <div className="kh-card w-full max-w-md space-y-3 p-4" data-tone="FAIL" role="alert">
        <h2 className="text-base font-semibold text-ink">
          {isIt ? 'Impossibile aprire i dati salvati' : 'Could not open saved data'}
        </h2>
        <p className="text-sm text-muted">
          {isIt
            ? 'Il database locale è temporaneamente bloccato o non leggibile. Riprova o scarica un backup di emergenza.'
            : 'Local storage is temporarily blocked or unreadable. Retry or download an emergency backup before continuing.'}
        </p>
        <div className="flex flex-col gap-2">
          <button type="button" className="kh-btn pressable" data-variant="solid" onClick={onRetry}>
            {isIt ? 'Riprova' : 'Retry'}
          </button>
          <button type="button" className="kh-btn pressable" onClick={() => { void exportBackup(); }}>
            {isIt ? 'Scarica backup di emergenza' : 'Download emergency backup'}
          </button>
        </div>
        <p className="text-xs text-muted break-words">{message}</p>
      </div>
    </div>
  );
}

function mountApp(root: ReturnType<typeof createRoot>) {
  if (previewConfig) {
    void (async () => {
      const { buildPreviewState } = await import('./data/previewState');
      const [initial] = await Promise.all([
        buildPreviewState(previewConfig),
        loadLocale(previewConfig.lang),
        isCoachPreviewSection(previewConfig.section) ? loadCoachTabs() : Promise.resolve(undefined),
      ]);
      root.render(
        <StrictMode>
          <ErrorBoundary scope="root"><App initial={initial} preview={previewConfig} /></ErrorBoundary>
        </StrictMode>,
      );
      dismissSplash();
    })();
    return;
  }

  void loadStateDetailed()
    .then(async ({ state: initial, loadError }) => {
      if (loadError) {
        dismissSplash();
        root.render(
          <StrictMode>
            <StorageRecoveryScreen message={loadError} onRetry={() => mountApp(root)} />
          </StrictMode>,
        );
        return;
      }
      const bootLang =
        initial.profile?.language ??
        (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('it') ? 'it' : 'en');
      if (initial.profile?.role === 'COACH') {
        await Promise.all([loadLocale(bootLang), loadCoachTabs()]);
      } else {
        await loadLocale(bootLang);
        const discipline = initial.profile?.discipline ?? 'MAG';
        void loadCopCatalog(discipline).catch(() => undefined);
        void loadFgiCatalogs(discipline).catch(() => undefined);
      }
      root.render(
        <StrictMode>
          <ErrorBoundary scope="root"><App initial={initial} /></ErrorBoundary>
        </StrictMode>,
      );
      requestAnimationFrame(() => requestAnimationFrame(dismissSplash));
    })
    .catch((err) => {
      console.error('Failed to boot Kohei:', err);
      dismissSplash();
      root.render(
        <StrictMode>
          <StorageRecoveryScreen
            message={err instanceof Error ? err.message : String(err)}
            onRetry={() => mountApp(root)}
          />
        </StrictMode>,
      );
    });
}

// The diary is read from IndexedDB before the first render, so the provider starts with the real state
// (no onboarding flash for a returning athlete). The pre-paint script in index.html already set the colours.
mountApp(createRoot(document.getElementById('root')!));
