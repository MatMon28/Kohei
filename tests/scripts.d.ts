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
  export interface ExportContextOptions {
    rootDir?: string;
    outDir?: string;
    only?: string[];
    catalogOnly?: boolean;
    files?: string[];
    bundleFile?: string;
    blocks?: ExportBlockSpec[];
    lineNumbers?: boolean;
  }
  export interface ExportContextResult {
    ok: boolean;
    deletedTxt: string[];
    outputs: Array<{ fileName: string; files: string[]; bytes: number }>;
  }

  export const DEFAULT_ROOT: string;
  export const DEFAULT_OUT_DIR: string;
  export const MAX_BYTES: number;
  export const MODULES: readonly ExportModuleDef[];
  export function classifyFile(relPath: string): string | null;
  export function resolveModules(rootDir?: string): ResolveModulesResult;
  export function extractExportedSymbols(rawContent: string, relPath?: string): string[];
  export function generateCatalog(modules: ResolvedModule[], rootDir?: string): string;
  export function exportContext(options?: ExportContextOptions): ExportContextResult;
}
