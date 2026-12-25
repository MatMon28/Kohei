import type { Discipline, Language } from '../types';

export type PreviewSectionId =
  | 'g-train'
  | 'g-dscore'
  | 'g-planprep'
  | 'g-compstats'
  | 'c-session'
  | 'c-schedule'
  | 'c-music'
  | 'c-groups';

export type PreviewProgram = 'COP' | 'FGI_GOLD' | 'FGI_SILVER';
export type PreviewColorMode = 'light' | 'dark';

export interface PreviewConfig {
  section: PreviewSectionId;
  lang: Language;
  mode: PreviewColorMode;
  discipline: Discipline;
  program: PreviewProgram;
  slide: number;
}

export interface PreviewSyncMessage {
  type: 'kh-preview-sync';
  lang: Language;
  mode: PreviewColorMode;
  discipline: Discipline;
  program: PreviewProgram;
  slide: number;
}

export interface PreviewChildMessage {
  type: 'kh-preview-ready' | 'kh-preview-slide';
  section: PreviewSectionId;
  slide?: number;
}

const VALID_SECTIONS = new Set<string>([
  'g-train',
  'g-dscore',
  'g-planprep',
  'g-compstats',
  'c-session',
  'c-schedule',
  'c-music',
  'c-groups',
]);

function isPreviewSectionId(value: string | null): value is PreviewSectionId {
  return value !== null && VALID_SECTIONS.has(value);
}

/** True when the current window was booted as an embedded live preview inside PwaInstallScreen. */
export function isPreviewMode(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = new URLSearchParams(window.location.search).get('preview');
  return isPreviewSectionId(raw);
}

export function parsePreviewConfig(search?: string): PreviewConfig | null {
  const rawSearch = search !== undefined ? search : (typeof window !== 'undefined' ? window.location.search : '');
  if (!rawSearch) return null;
  const params = new URLSearchParams(rawSearch);
  const section = params.get('preview');
  if (!isPreviewSectionId(section)) return null;
  const lang: Language = params.get('lang') === 'it' ? 'it' : 'en';
  const mode: PreviewColorMode = params.get('mode') === 'dark' ? 'dark' : 'light';
  const discipline: Discipline = params.get('disc') === 'WAG' ? 'WAG' : 'MAG';
  const progParam = params.get('prog');
  const program: PreviewProgram =
    progParam === 'FGI_GOLD' || progParam === 'FGI_SILVER' ? progParam : 'COP';
  const rawSlide = Number(params.get('slide'));
  const slide = Number.isFinite(rawSlide) ? Math.max(0, Math.min(3, Math.floor(rawSlide))) : 0;
  return { section, lang, mode, discipline, program, slide };
}

export function buildPreviewUrl(config: PreviewConfig): string {
  const params = new URLSearchParams({
    preview: config.section,
    lang: config.lang,
    mode: config.mode,
    disc: config.discipline,
    prog: config.program,
    slide: String(config.slide),
  });
  return `./?${params.toString()}`;
}

export function isCoachPreviewSection(section: PreviewSectionId): boolean {
  return section.startsWith('c-');
}
