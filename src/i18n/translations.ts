import { en } from './en';
import { it } from './it';

/** English / Italian string catalogue. Apparatus codes and names live in src/data/apparatus.ts. */
export const translations = { en, it };

export type Translations = typeof en;
