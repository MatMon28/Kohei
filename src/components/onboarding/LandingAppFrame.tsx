import { useCallback, useEffect, useRef, useState } from 'react';
import type { Discipline, Language } from '../../types';
import {
  buildPreviewUrl,
  type PreviewChildMessage,
  type PreviewColorMode,
  type PreviewProgram,
  type PreviewSectionId,
  type PreviewSyncMessage,
} from '../../utils/previewMode';

interface LandingAppFrameProps {
  section: PreviewSectionId;
  title: string;
  language: Language;
  mode: PreviewColorMode;
  discipline: Discipline;
  program: PreviewProgram;
  slide: number;
  eager?: boolean;
}

/**
 * Mounts the real Kohei web app inside an isolated 390px phone iframe (`?preview=<section>`).
 * Subsequent changes to language, Light/Dark mode, MAG/WAG, competition program, or highlight slide
 * are synced live over `postMessage` without reloading the iframe.
 */
export function LandingAppFrame({
  section,
  title,
  language,
  mode,
  discipline,
  program,
  slide,
  eager = false,
}: LandingAppFrameProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [initialSrc, setInitialSrc] = useState<string | null>(() => (
    eager ? buildPreviewUrl({ section, lang: language, mode, discipline, program, slide }) : null
  ));
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);

  const latestRef = useRef({ section, lang: language, mode, discipline, program, slide });
  useEffect(() => {
    latestRef.current = { section, lang: language, mode, discipline, program, slide };
  }, [section, language, mode, discipline, program, slide]);

  useEffect(() => {
    if (initialSrc) return;
    if (typeof IntersectionObserver === 'undefined') {
      const id = window.setTimeout(() => setInitialSrc(buildPreviewUrl(latestRef.current)), 0);
      return () => window.clearTimeout(id);
    }
    const el = hostRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInitialSrc(buildPreviewUrl(latestRef.current));
          obs.disconnect();
        }
      },
      { rootMargin: '320px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [initialSrc]);

  const sendSync = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const msg: PreviewSyncMessage = {
      type: 'kh-preview-sync',
      lang: language,
      mode,
      discipline,
      program,
      slide,
    };
    try {
      win.postMessage(msg, window.location.origin);
    } catch { /* ignore detached frames */ }
  }, [language, mode, discipline, program, slide]);

  const sendSyncRef = useRef(sendSync);
  useEffect(() => {
    sendSyncRef.current = sendSync;
  }, [sendSync]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      const win = iframeRef.current?.contentWindow;
      if (win && event.source && event.source !== win) return;
      const data = event.data as Partial<PreviewChildMessage> | null;
      if (data?.type === 'kh-preview-ready' && data.section === section) {
        setLoaded(true);
        setReady(true);
        sendSyncRef.current();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [section]);

  // Safety fallback: reveal the iframe if onLoad fired but kh-preview-ready was delayed.
  useEffect(() => {
    if (!loaded || ready) return;
    const timer = window.setTimeout(() => setReady(true), 2500);
    return () => window.clearTimeout(timer);
  }, [loaded, ready]);

  useEffect(() => {
    if (!loaded) return;
    sendSync();
  }, [loaded, sendSync]);

  return (
    <div ref={hostRef} className="kh-landing-phone mx-auto w-full max-w-[390px]">
      {!ready && (
        <div className="kh-landing-skeleton space-y-3 p-4" aria-hidden="true">
          <div className="mx-auto h-7 w-40 rounded-full bg-inset" />
          <div className="h-24 rounded-2xl bg-inset" />
          <div className="h-24 rounded-2xl bg-inset" />
          <div className="h-20 rounded-2xl bg-inset" />
        </div>
      )}
      {initialSrc && (
        <iframe
          ref={iframeRef}
          title={title}
          src={initialSrc}
          onLoad={() => {
            setLoaded(true);
            sendSync();
          }}
          className="kh-landing-iframe"
          data-ready={ready ? 'true' : 'false'}
        />
      )}
    </div>
  );
}
