import { Component, type ErrorInfo, type ReactNode } from 'react';
import { buildEmergencyBackup } from '../../storage/emergencyBackup';
import { readBootCache } from '../../storage/bootCache';
import { saveLocalFile } from '../../utils/fileExport';

export type ErrorBoundaryScope = 'root' | 'tab';

interface Props {
  scope: ErrorBoundaryScope;
  /** Tab scope only: switches to the home tab (the boundary is keyed by tab, so it resets itself). */
  onHome?: () => void;
  children: ReactNode;
}

interface State {
  error: Error | null;
  backupStatus: { kind: 'idle' | 'busy' | 'ok' | 'error'; message?: string };
}

const COPY = {
  en: {
    rootTitle: 'Something went wrong',
    rootBody: 'Kohei hit an unexpected error. Your data is stored on this device and has not been deleted.',
    tabTitle: 'This page could not be shown',
    tabBody: 'The rest of the app still works. Your data is safe.',
    reload: 'Reload app',
    retry: 'Retry',
    home: 'Go to Home tab',
    backup: 'Download emergency JSON backup',
    working: 'Preparing backup…',
    saved: 'Backup saved.',
    cancelled: 'Backup cancelled.',
    failed: 'Backup failed: ',
    details: 'Technical details',
  },
  it: {
    rootTitle: 'Qualcosa è andato storto',
    rootBody: 'Kohei ha riscontrato un errore imprevisto. I tuoi dati sono salvati su questo dispositivo e non sono stati eliminati.',
    tabTitle: 'Impossibile mostrare questa pagina',
    tabBody: 'Il resto dell’app funziona ancora. I tuoi dati sono al sicuro.',
    reload: 'Ricarica app',
    retry: 'Riprova',
    home: 'Vai alla scheda Home',
    backup: 'Scarica backup JSON di emergenza',
    working: 'Preparazione del backup…',
    saved: 'Backup salvato.',
    cancelled: 'Backup annullato.',
    failed: 'Backup non riuscito: ',
    details: 'Dettagli tecnici',
  },
} as const;

/** Language without React context or i18n: the boundary must render even when those crashed. */
function detectBoundaryLanguage(): 'en' | 'it' {
  try {
    return document.documentElement.lang === 'it' || readBootCache().language === 'it' ? 'it' : 'en';
  } catch {
    return 'en';
  }
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, backupStatus: { kind: 'idle' } };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`Kohei ${this.props.scope} error boundary caught:`, error, info.componentStack);
  }

  private retry = (): void => {
    this.setState({ error: null, backupStatus: { kind: 'idle' } });
  };

  private downloadBackup = async (): Promise<void> => {
    const copy = COPY[detectBoundaryLanguage()];
    this.setState({ backupStatus: { kind: 'busy' } });
    try {
      const backup = await buildEmergencyBackup();
      const result = await saveLocalFile(backup.json, backup.filename);
      this.setState({ backupStatus: result.cancelled ? { kind: 'idle', message: copy.cancelled } : { kind: 'ok' } });
    } catch (error) {
      this.setState({ backupStatus: { kind: 'error', message: error instanceof Error ? error.message : String(error) } });
    }
  };

  render(): ReactNode {
    const { error, backupStatus } = this.state;
    if (!error) return this.props.children;
    const { scope, onHome } = this.props;
    const copy = COPY[detectBoundaryLanguage()];
    const isRoot = scope === 'root';
    const status =
      backupStatus.kind === 'busy' ? copy.working
        : backupStatus.kind === 'ok' ? copy.saved
        : backupStatus.kind === 'error' ? copy.failed + backupStatus.message
        : backupStatus.message;

    const card = (
      <div className="kh-card w-full max-w-md space-y-3 p-4" data-tone="FAIL" role="alert">
        <h2 className="text-base font-semibold text-ink">{isRoot ? copy.rootTitle : copy.tabTitle}</h2>
        <p className="text-sm text-muted">{isRoot ? copy.rootBody : copy.tabBody}</p>
        <div className="flex flex-col gap-2">
          {isRoot ? (
            <button type="button" className="kh-btn pressable" data-variant="solid" onClick={() => window.location.reload()}>
              {copy.reload}
            </button>
          ) : (
            <>
              <button type="button" className="kh-btn pressable" data-variant="solid" onClick={this.retry}>
                {copy.retry}
              </button>
              {onHome && (
                <button type="button" className="kh-btn pressable" onClick={onHome}>
                  {copy.home}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="kh-btn pressable"
            disabled={backupStatus.kind === 'busy'}
            onClick={() => { void this.downloadBackup(); }}
          >
            {copy.backup}
          </button>
        </div>
        {status && <p className="text-xs text-muted" role="status">{status}</p>}
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">{copy.details}</summary>
          <pre className="mt-1 whitespace-pre-wrap break-words">{error.message}</pre>
        </details>
      </div>
    );

    if (!isRoot) return <div className="flex justify-center py-6">{card}</div>;
    return <div className="flex min-h-dvh items-center justify-center bg-canvas p-4">{card}</div>;
  }
}
