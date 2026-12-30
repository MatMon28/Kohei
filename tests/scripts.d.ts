declare module '*scripts/export-agent-context.mjs' {
  export interface ExportModuleDef {
    id: string;
    title: string;
    description: string;
    keyPaths: string;
    include: string[];
    exclude?: string[];
  }
  export interface ResolvedModule extends ExportModuleDef {
    files: string[];
  }
  export interface ResolveModulesResult {
    modules: ResolvedModule[];
    uncategorized: string[];
    duplicates: Array<{ file: string; modules: string[] }>;
  }
  export interface ExportBlockSpec {
    fileName: string;
    files: string[];
  }
  export interface ExportPresetDef {
    id: string;
    title: string;
    description: string;
    defaultFileName: string;
    includeAllExamples: boolean;
  }
  export interface ExportSkillRefInfo {
    id: string;
    refRelPath: string;
    refExists: boolean;
    originalRef: string | null;
  }
  export interface ExportContextOptions {
    rootDir?: string;
    outDir?: string;
    only?: string[];
    catalogOnly?: boolean;
    files?: string[];
    bundleFile?: string;
    blocks?: ExportBlockSpec[];
    preset?: string;
    apparatus?: string[];
    skills?: string[];
    discipline?: string;
    groups?: Array<number | string>;
    limit?: number;
    includeDone?: boolean;
    allCatalog?: boolean;
    refs?: boolean | 'pdf' | 'sheets' | 'png';
    maxKb?: number;
    lineNumbers?: boolean;
  }
  export interface ExportPresetRefsOptions {
    rootDir?: string;
    outDir?: string;
    targetSkills: Array<Record<string, unknown>>;
    bundleStem?: string;
    mode?: 'pdf' | 'sheets' | 'png';
    perPage?: number | null;
    silent?: boolean;
  }
  export interface ExportPresetRefsResult {
    mode: string;
    exportedFiles: Array<{ relPath: string; bytes: number; skillCount: number; pageCount?: number }>;
    okCount: number;
    skippedCount: number;
    skippedIds: string[];
  }
  export interface ExportContextResult {
    ok: boolean;
    deletedTxt: string[];
    outputs: Array<{ fileName: string; files: string[]; bytes: number }>;
    presetMeta?: {
      id: string;
      bundleStem: string;
      refsMode: string | null;
      refsFileName: string | null;
      apparatus: string[] | null;
      targetSkills: Array<Record<string, unknown>>;
      skillRefs: ExportSkillRefInfo[];
    };
  }

  export const DEFAULT_ROOT: string;
  export const DEFAULT_OUT_DIR: string;
  export const MAX_BYTES: number;
  export const MODULES: readonly ExportModuleDef[];
  export const PRESETS: readonly ExportPresetDef[];
  export const SKILL_REDESIGN_APPARATUS: readonly string[];
  export const VALID_REF_MODES: readonly string[];
  export function classifyFile(relPath: string): string | null;
  export function resolveModules(rootDir?: string): ResolveModulesResult;
  export function expandFileSpecs(
    rootDir: string,
    rawSpecs: string[],
  ): { files: string[]; missing: string[] };
  export function extractExportedSymbols(rawContent: string, relPath?: string): string[];
  export function generateCatalog(modules: ResolvedModule[], rootDir?: string): string;
  export function exportContext(options?: ExportContextOptions): ExportContextResult;
  export function exportPresetRefs(options: ExportPresetRefsOptions): Promise<ExportPresetRefsResult>;
}
