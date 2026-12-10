import type {
  Apparatus,
  GoldAvanzatoLevel,
  GoldBaseLevel,
  GoldBaseSkillMeta,
  GoldLevelId,
  GoldProgram,
  Skill,
} from '../types';

export const GOLD_BASE_LEVELS: readonly GoldBaseLevel[] = ['L3', 'L4', 'L5'];
export const GOLD_AVANZATO_LEVELS: readonly GoldAvanzatoLevel[] = ['L1', 'L2', 'L3', 'L4', 'L5'];

export const GOLD_LEVEL_IDS: readonly GoldLevelId[] = [
  'BASE_L3',
  'BASE_L4',
  'BASE_L5',
  'AVANZATO_L1',
  'AVANZATO_L2',
  'AVANZATO_L3',
  'AVANZATO_L4',
  'AVANZATO_L5',
];

export function parseGoldLevel(id: GoldLevelId): { program: GoldProgram; level: GoldAvanzatoLevel } {
  const [program, level] = id.split('_') as [GoldProgram, GoldAvanzatoLevel];
  return { program, level };
}

export function buildGoldLevelId(program: GoldProgram, level: GoldAvanzatoLevel): GoldLevelId {
  if (program === 'BASE') {
    const clamped: GoldBaseLevel = level === 'L1' || level === 'L2' ? 'L3' : level;
    return `BASE_${clamped}` as GoldLevelId;
  }
  return `AVANZATO_${level}` as GoldLevelId;
}

export function formatGoldLevelLabel(id: GoldLevelId): string {
  const { program, level } = parseGoldLevel(id);
  return `${program === 'BASE' ? 'Base' : 'Avanzato'} ${level}`;
}

type GoldBaseApparatus = GoldBaseSkillMeta['apparatus'];
type GoldBaseRow = GoldBaseSkillMeta['row'];
type GoldBaseCol = GoldBaseSkillMeta['column'];

type BaseCellTuple = readonly [
  level: GoldBaseLevel,
  apparatus: GoldBaseApparatus,
  row: GoldBaseRow,
  column: GoldBaseCol,
  text: string,
  expandedIt: string,
  opts?: {
    alternatives?: readonly string[];
    isArtisticInterpretation?: boolean;
  },
];

function isMandatoryRow(apparatus: GoldBaseApparatus, row: GoldBaseRow): boolean {
  if (apparatus === 'VT') return true;
  return row === 1 || row === 2 || row === 6;
}

function hasLandingFor(apparatus: GoldBaseApparatus, row: GoldBaseRow): boolean {
  if (apparatus === 'VT') return true;
  if (apparatus === 'UB' || apparatus === 'BB') return row === 6;
  return row === 1 || row === 2 || row === 6;
}

function buildBaseCell(tuple: BaseCellTuple): Skill {
  const [level, apparatus, row, column, text, expandedIt, opts] = tuple;
  const isMandatory = isMandatoryRow(apparatus, row);
  const difficultyValue = Number.parseFloat(column);
  const isDismount = (apparatus === 'UB' || apparatus === 'BB') && row === 6;

  return {
    id: `gold-base:2026:${level}:${apparatus}:R${row}:${column}`,
    source: 'FGI_GOLD_BASE_2026',
    discipline: 'WAG',
    apparatus,
    codeNumber: `${level} R${row} · ${column.replace('.', ',')}`,
    nameEn: text,
    nameIt: text,
    difficultyValue,
    isDismount,
    hasLanding: hasLandingFor(apparatus, row),
    shorthandSvgPath: null,
    goldBaseMeta: {
      level,
      apparatus,
      row,
      column,
      isMandatory,
      ...(opts?.isArtisticInterpretation ? { isArtisticInterpretation: true } : {}),
      alternatives: opts?.alternatives ? [...opts.alternatives] : [text],
      expandedIt,
    },
    tags: ['GOLD_BASE', level, ...(isMandatory ? ['MANDATORY'] : [])],
    createdAt: '',
  };
}

const RAW_GOLD_BASE_CELLS: readonly BaseCellTuple[] = [
  // ---- VT ----
  ['L3', 'VT', 1, '4.00', 'Yurchenko con arrivo in piedi sul rialzo', '1° Salto L3: Yurchenko con arrivo in piedi sul rialzo'],
  ['L3', 'VT', 1, '5.00', 'Yurchenko con arrivo supino sul rialzo', '1° Salto L3: Yurchenko con arrivo supino sul rialzo'],
  ['L3', 'VT', 2, '4.00', 'Ribaltata con arrivo in piedi sul rialzo', '2° Salto L3: Ribaltata con arrivo in piedi sul rialzo'],

  ['L4', 'VT', 1, '4.00', 'Yurchenko con arrivo in piedi o supino sul rialzo', '1° Salto L4: Yurchenko con arrivo in piedi o supino sul rialzo', {
    alternatives: ['Yurchenko con arrivo in piedi sul rialzo', 'Yurchenko con arrivo supino sul rialzo'],
  }],
  ['L4', 'VT', 1, '5.00', 'Yurchenko con 1/2 giro nel secondo volo arrivo in piedi (braccia lungo il corpo)', '1° Salto L4: Yurchenko con 1/2 giro nel secondo volo e arrivo in piedi (braccia lungo il corpo)'],
  ['L4', 'VT', 2, '4.00', 'Ribaltata con arrivo in piedi sul rialzo', '2° Salto L4: Ribaltata con arrivo in piedi sul rialzo'],
  ['L4', 'VT', 2, '5.00', 'Yurchenko con 1/2 giro nel primo volo + Ribaltata con arrivo supino sul rialzo', '2° Salto L4: Yurchenko con 1/2 giro nel primo volo + Ribaltata con arrivo supino sul rialzo'],

  ['L5', 'VT', 1, '4.00', 'Yurchenko con arrivo in piedi o supino sul rialzo', '1° Salto L5: Yurchenko con arrivo in piedi o supino sul rialzo', {
    alternatives: ['Yurchenko con arrivo in piedi sul rialzo', 'Yurchenko con arrivo supino sul rialzo'],
  }],
  ['L5', 'VT', 1, '5.00', 'Yurchenko con 1/2 giro nel secondo volo arrivo in piedi (braccia lungo il corpo)', '1° Salto L5: Yurchenko con 1/2 giro nel secondo volo e arrivo in piedi (braccia lungo il corpo)'],
  ['L5', 'VT', 2, '4.00', 'Ribaltata con arrivo in piedi sul rialzo', '2° Salto L5: Ribaltata con arrivo in piedi sul rialzo'],
  ['L5', 'VT', 2, '5.00', 'Yurchenko con 1/2 giro nel primo volo + Ribaltata con arrivo in piedi sul rialzo', '2° Salto L5: Yurchenko con 1/2 giro nel primo volo + Ribaltata con arrivo in piedi sul rialzo'],

  // ---- UB L3 ----
  ['L3', 'UB', 1, '1.00', 'Slancio d posa dei piedi SI (per portarsi SS) + Kippe + slancio in verticale (entro 30°)', 'Slancio dietro con posa dei piedi sullo staggio inferiore (per portarsi allo staggio superiore) + kippe + slancio in verticale (entro 30°)'],
  ['L3', 'UB', 2, '1.00', 'Capovolta o Stalder o Giro di pianta (+O)', 'Capovolta, Stalder oppure giro di pianta sopra l’orizzontale (+O)', {
    alternatives: ['Capovolta (+O)', 'Stalder (+O)', 'Giro di pianta (+O)'],
  }],
  ['L3', 'UB', 3, '1.00', 'Granvolta', 'Granvolta'],
  ['L3', 'UB', 4, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L3', 'UB', 5, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L3', 'UB', 5, '1.50', "Granvolta + 180° swing solo se di seguito all'elemento della riga 4", "Granvolta con 180° in swing (solo se eseguita di seguito all'elemento della riga 4)"],
  ['L3', 'UB', 6, '1.00', 'Uscita in fioretto a gambe unite', 'Uscita in fioretto a gambe unite'],
  ['L3', 'UB', 6, '1.50', 'Uscita in salto indietro teso', 'Uscita in salto indietro a corpo teso'],

  // ---- UB L4 ----
  ['L4', 'UB', 1, '1.00', 'Slancio d posa dei piedi SI (per portarsi SS) + Kippe + slancio in verticale (entro 30°)', 'Slancio dietro con posa dei piedi sullo staggio inferiore (per portarsi allo staggio superiore) + kippe + slancio in verticale (entro 30°)'],
  ['L4', 'UB', 2, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L4', 'UB', 3, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L4', 'UB', 4, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L4', 'UB', 4, '1.50', '(Capovolta o Stalder) + 180° swing', 'Capovolta o Stalder con 180° in swing', {
    alternatives: ['Capovolta + 180° swing', 'Stalder + 180° swing'],
  }],
  ['L4', 'UB', 5, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L4', 'UB', 5, '1.50', '(Giro di pianta o Stalder) + 180° swing', 'Giro di pianta o Stalder con 180° in swing', {
    alternatives: ['Giro di pianta + 180° swing', 'Stalder + 180° swing'],
  }],
  ['L4', 'UB', 6, '0.50', 'Uscita in fioretto a gambe unite', 'Uscita in fioretto a gambe unite'],
  ['L4', 'UB', 6, '1.00', 'Uscita in salto indietro teso', 'Uscita in salto indietro a corpo teso'],
  ['L4', 'UB', 6, '1.50', '(Granvolta + 180° + Uscita in salto avanti teso) o (Uscita in doppio salto indietro R o K)', 'Granvolta con 180° + uscita in salto avanti teso oppure uscita in doppio salto indietro raccolto o carpiato', {
    alternatives: ['Granvolta + 180° + Uscita in salto avanti teso', 'Uscita in doppio salto indietro R', 'Uscita in doppio salto indietro K'],
  }],

  // ---- UB L5 ----
  ['L5', 'UB', 1, '1.00', 'Slancio d posa dei piedi SI (per portarsi SS) + Kippe + slancio in verticale (entro 30°)', 'Slancio dietro con posa dei piedi sullo staggio inferiore (per portarsi allo staggio superiore) + kippe + slancio in verticale (entro 30°)'],
  ['L5', 'UB', 2, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L5', 'UB', 3, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L5', 'UB', 4, '1.00', '(Giro di pianta o Stalder) + 180° swing', 'Giro di pianta o Stalder con 180° in swing', {
    alternatives: ['Giro di pianta + 180° swing', 'Stalder + 180° swing'],
  }],
  ['L5', 'UB', 4, '1.50', 'Stalder unito + 180° swing', 'Stalder a gambe unite con 180° in swing'],
  ['L5', 'UB', 5, '1.00', 'Granvolta + 180° swing', 'Granvolta con 180° in swing'],
  ['L5', 'UB', 5, '1.50', 'Capovolta + 180° swing', 'Capovolta con 180° in swing'],
  ['L5', 'UB', 6, '0.50', 'Uscita in fioretto a gambe unite', 'Uscita in fioretto a gambe unite'],
  ['L5', 'UB', 6, '1.00', 'Uscita in salto indietro teso', 'Uscita in salto indietro a corpo teso'],
  ['L5', 'UB', 6, '1.50', '(Granvolta + 180° + Uscita in salto avanti teso) o (Uscita in doppio salto indietro R o K)', 'Granvolta con 180° + uscita in salto avanti teso oppure uscita in doppio salto indietro raccolto o carpiato', {
    alternatives: ['Granvolta + 180° + Uscita in salto avanti teso', 'Uscita in doppio salto indietro R', 'Uscita in doppio salto indietro K'],
  }],

  // ---- SB L3 ----
  ['L3', 'SB', 1, '1.00', "Partenza dall'appoggio slancio in verticale + granvolta indietro (di petto)", "Partenza dall'appoggio: slancio in verticale + granvolta indietro (di petto)"],
  ['L3', 'SB', 2, '1.00', 'capovolta alla verticale', 'Capovolta alla verticale'],
  ['L3', 'SB', 3, '1.00', 'capovolta alla verticale', 'Capovolta alla verticale'],
  ['L3', 'SB', 3, '1.50', 'capovolta alla verticale (solo se è la seconda consecutiva)', 'Capovolta alla verticale (solo se è la seconda consecutiva)'],
  ['L3', 'SB', 4, '1.00', 'capovolta alla verticale swing', 'Capovolta alla verticale in swing'],
  ['L3', 'SB', 5, '1.00', '2 Granvolte di dorso (la seconda swing)', '2 granvolte di dorso (la seconda in swing)'],
  ['L3', 'SB', 5, '1.50', '2 Granvolte di dorso (la seconda swing MINIMO 10° DALLA VERTICALE)', '2 granvolte di dorso (la seconda in swing ad almeno 10° dalla verticale)'],
  ['L3', 'SB', 6, '1.00', "Dalla verticale kippe e ritorno all'appoggio", "Dalla verticale: kippe e ritorno all'appoggio"],

  // ---- SB L4 ----
  ['L4', 'SB', 1, '1.00', "Partenza dall'appoggio slancio in verticale + granvolta indietro (di petto)", "Partenza dall'appoggio: slancio in verticale + granvolta indietro (di petto)"],
  ['L4', 'SB', 2, '1.00', 'capovolta alla verticale', 'Capovolta alla verticale'],
  ['L4', 'SB', 3, '1.00', 'capovolta alla verticale', 'Capovolta alla verticale'],
  ['L4', 'SB', 3, '1.50', 'capovolta alla verticale (solo se è la seconda consecutiva)', 'Capovolta alla verticale (solo se è la seconda consecutiva)'],
  ['L4', 'SB', 4, '1.00', 'capovolta alla verticale swing', 'Capovolta alla verticale in swing'],
  ['L4', 'SB', 4, '1.50', 'capovolta alla verticale swing (MINIMO 10° DALLA VERTICALE)', 'Capovolta alla verticale in swing (minimo 10° dalla verticale)'],
  ['L4', 'SB', 5, '1.00', '2 Granvolta di dorso (la seconda swing)', '2 granvolte di dorso (la seconda in swing)'],
  ['L4', 'SB', 5, '1.50', '2 Giri di pianta avanti in verticale (il secondo swing)', '2 giri di pianta avanti in verticale (il secondo in swing)'],
  ['L4', 'SB', 6, '1.00', "Dalla verticale kippe e ritorno all'appoggio", "Dalla verticale: kippe e ritorno all'appoggio"],

  // ---- SB L5 ----
  ['L5', 'SB', 1, '1.00', "Partenza dall'appoggio slancio in verticale + granvolta indietro (di petto)", "Partenza dall'appoggio: slancio in verticale + granvolta indietro (di petto)"],
  ['L5', 'SB', 2, '1.00', 'capovolta alla verticale', 'Capovolta alla verticale'],
  ['L5', 'SB', 3, '1.00', 'Giro di pianta e senza riaprire stalder unito', 'Giro di pianta e, senza riaprire, Stalder a gambe unite'],
  ['L5', 'SB', 3, '1.50', 'Stalder unito', 'Stalder a gambe unite'],
  ['L5', 'SB', 4, '1.00', 'capovolta alla verticale swing', 'Capovolta alla verticale in swing'],
  ['L5', 'SB', 4, '1.50', 'capovolta alla verticale swing (MINIMO 10° DALLA VERTICALE)', 'Capovolta alla verticale in swing (minimo 10° dalla verticale)'],
  ['L5', 'SB', 5, '1.00', '2 Granvolta di dorso (la seconda swing)', '2 granvolte di dorso (la seconda in swing)'],
  ['L5', 'SB', 5, '1.50', '2 Giri di pianta avanti in verticale (il secondo swing)', '2 giri di pianta avanti in verticale (il secondo in swing)'],
  ['L5', 'SB', 6, '1.00', "Dalla verticale kippe e ritorno all'appoggio", "Dalla verticale: kippe e ritorno all'appoggio"],

  // ---- BB L3 ----
  ['L3', 'BB', 1, '1.00', 'Verticale di impostazione LONGITUDINALMENTE ALLA TRAVE (con partenza e arrivo in squadra divaricata)', 'Verticale di impostazione longitudinalmente alla trave (partenza e arrivo in squadra divaricata)'],
  ['L3', 'BB', 2, '1.00', 'Serie: Verticale Sagittale + 1 flic', 'Serie: verticale sagittale + 1 flic flac'],
  ['L3', 'BB', 2, '1.50', 'Serie 2 flic', 'Serie di 2 flic flac'],
  ['L3', 'BB', 3, '1.00', 'Rovesciata Avanti + Ruota (senza passi intermedi)', 'Rovesciata avanti + ruota (senza passi intermedi)'],
  ['L3', 'BB', 4, '1.00', 'Piroetta 360° in passè', 'Piroetta di 360° in passé'],
  ['L3', 'BB', 5, '1.00', 'Serie: Enjambeè cambio + Enjambeè sul posto', 'Serie: enjambée cambio + enjambée sul posto'],
  ['L3', 'BB', 5, '1.50', 'Serie: Enjambeè cambio + Enjambeè sul posto + flic', 'Serie: enjambée cambio + enjambée sul posto + flic flac'],
  ['L3', 'BB', 6, '1.00', 'Uscita: Rondata salto indietro raccolto con apertura', 'Uscita: rondata + salto indietro raccolto con apertura'],

  // ---- BB L4 ----
  ['L4', 'BB', 1, '1.00', 'Verticale di impostazione LONGITUDINALMENTE ALLA TRAVE (con partenza e arrivo in squadra divaricata)', 'Verticale di impostazione longitudinalmente alla trave (partenza e arrivo in squadra divaricata)'],
  ['L4', 'BB', 2, '1.00', 'Serie: Verticale Sagittale + Serie di 2 flic', 'Serie: verticale sagittale + serie di 2 flic flac'],
  ['L4', 'BB', 2, '1.50', 'Serie 3 flic', 'Serie di 3 flic flac'],
  ['L4', 'BB', 3, '1.00', 'Rovesciata Avanti + Ruota (senza passi intermedi)', 'Rovesciata avanti + ruota (senza passi intermedi)'],
  ['L4', 'BB', 3, '1.50', 'Rovesciata Avanti + Ruota + Rovesciata Indietro (senza passi intermedi)', 'Rovesciata avanti + ruota + rovesciata indietro (senza passi intermedi)'],
  ['L4', 'BB', 4, '1.00', 'Piroetta 360° in passè', 'Piroetta di 360° in passé'],
  ['L4', 'BB', 5, '1.00', 'Serie: Enjambeè cambio + Enjambeè sul posto + flic', 'Serie: enjambée cambio + enjambée sul posto + flic flac'],
  ['L4', 'BB', 5, '1.50', 'Serie: Enjambeè cambio + Enjambeè sul posto + Salto Divaricato', 'Serie: enjambée cambio + enjambée sul posto + salto divaricato'],
  ['L4', 'BB', 6, '1.00', 'Uscita: Rondata salto indietro Carpiato o teso', 'Uscita: rondata + salto indietro carpiato o teso', {
    alternatives: ['Uscita: Rondata salto indietro Carpiato', 'Uscita: Rondata salto indietro teso'],
  }],

  // ---- BB L5 ----
  ['L5', 'BB', 1, '1.00', 'Verticale di impostazione LONGITUDINALMENTE ALLA TRAVE (con partenza e arrivo in squadra divaricata)', 'Verticale di impostazione longitudinalmente alla trave (partenza e arrivo in squadra divaricata)'],
  ['L5', 'BB', 2, '1.00', 'Serie 3 flic', 'Serie di 3 flic flac'],
  ['L5', 'BB', 2, '1.50', 'Flic + salto Teso Smezzato o Salto indietro Raccolto', 'Flic flac + salto teso smezzato oppure salto indietro raccolto', {
    alternatives: ['Flic + salto Teso Smezzato', 'Flic + Salto indietro Raccolto'],
  }],
  ['L5', 'BB', 3, '1.00', 'Rovesciata Avanti + Ruota + Rovesciata Indietro (senza passi intermedi)', 'Rovesciata avanti + ruota + rovesciata indietro (senza passi intermedi)'],
  ['L5', 'BB', 4, '1.00', 'Piroetta 360° o Piroetta 360° in posizione accosciata', 'Piroetta di 360° oppure piroetta di 360° in posizione accosciata', {
    alternatives: ['Piroetta 360°', 'Piroetta 360° in posizione accosciata'],
  }],
  ['L5', 'BB', 4, '1.50', 'Piroetta 720° o Piroetta 720° in posizione accosciata', 'Piroetta di 720° oppure piroetta di 720° in posizione accosciata', {
    alternatives: ['Piroetta 720°', 'Piroetta 720° in posizione accosciata'],
  }],
  ['L5', 'BB', 5, '1.00', 'Serie: Enjambeè cambio + Enjambeè sul posto + Salto Divaricato', 'Serie: enjambée cambio + enjambée sul posto + salto divaricato'],
  ['L5', 'BB', 6, '1.00', 'Uscita: Rondata salto indietro Carpiato o teso', 'Uscita: rondata + salto indietro carpiato o teso', {
    alternatives: ['Uscita: Rondata salto indietro Carpiato', 'Uscita: Rondata salto indietro teso'],
  }],
  ['L5', 'BB', 6, '1.50', 'Uscita: Rondata salto indietro teso con 360°', 'Uscita: rondata + salto indietro teso con 360°'],

  // ---- FX L3 ----
  ['L3', 'FX', 1, '1.00', 'Da fermi 4 Flic + salto raccolto', 'Da fermi: 4 flic flac + salto raccolto'],
  ['L3', 'FX', 2, '1.00', 'Ribaltata a una gamba + Ribaltata + flic avanti + salto in estensione', 'Ribaltata a una gamba + ribaltata + flic flac avanti + salto in estensione'],
  ['L3', 'FX', 3, '1.00', 'Enjambeè + chassè + passo Enjambeè cambio', 'Enjambée + chassé + passo + enjambée cambio'],
  ['L3', 'FX', 3, '1.50', '2 Enjambeè cambio con gambe diverse collegati a piacere', '2 enjambée cambio con gambe diverse collegati a piacere'],
  ['L3', 'FX', 4, '1.00', '2 giri (720°) in passè', '2 giri (720°) in passé'],
  ['L3', 'FX', 5, '0.50', 'Valore interpretazione artistica: p. 0,50', 'Valore interpretazione artistica: p. 0,50', { isArtisticInterpretation: true }],
  ['L3', 'FX', 5, '1.00', 'Valore interpretazione artistica: p. 1,00', 'Valore interpretazione artistica: p. 1,00', { isArtisticInterpretation: true }],
  ['L3', 'FX', 5, '1.50', 'Valore interpretazione artistica: p. 1,50', 'Valore interpretazione artistica: p. 1,50', { isArtisticInterpretation: true }],
  ['L3', 'FX', 6, '1.00', 'Rondata + flic tempo + flic + salto indietro raccolto', 'Rondata + flic flac tempo + flic flac + salto indietro raccolto'],

  // ---- FX L4 ----
  ['L4', 'FX', 1, '1.00', 'Da fermi 4 Flic + salto carpiato o Teso', 'Da fermi: 4 flic flac + salto carpiato o teso', {
    alternatives: ['Da fermi 4 Flic + salto carpiato', 'Da fermi 4 Flic + salto Teso'],
  }],
  ['L4', 'FX', 2, '1.00', 'Ribaltata a una gamba + Ribaltata + flic avanti + Salto avanti raccolto', 'Ribaltata a una gamba + ribaltata + flic flac avanti + salto avanti raccolto'],
  ['L4', 'FX', 3, '1.00', 'Enjambeè cambio + chassè + Enjambeè cambio con mezzo giro', 'Enjambée cambio + chassé + enjambée cambio con mezzo giro'],
  ['L4', 'FX', 3, '1.50', 'Enjambeè cambio + chassè + Strug', 'Enjambée cambio + chassé + Strug'],
  ['L4', 'FX', 4, '1.00', '2 giri (720°) in passè', '2 giri (720°) in passé'],
  ['L4', 'FX', 5, '0.50', 'Valore interpretazione artistica: p. 0,50', 'Valore interpretazione artistica: p. 0,50', { isArtisticInterpretation: true }],
  ['L4', 'FX', 5, '1.00', 'Valore interpretazione artistica: p. 1,00', 'Valore interpretazione artistica: p. 1,00', { isArtisticInterpretation: true }],
  ['L4', 'FX', 5, '1.50', 'Valore interpretazione artistica: p. 1,50', 'Valore interpretazione artistica: p. 1,50', { isArtisticInterpretation: true }],
  ['L4', 'FX', 6, '1.00', 'Rondata + flic tempo + flic + salto indietro raccolto', 'Rondata + flic flac tempo + flic flac + salto indietro raccolto'],
  ['L4', 'FX', 6, '1.50', 'Rondata + flic tempo + flic tempo + flic + salto indietro raccolto', 'Rondata + flic flac tempo + flic flac tempo + flic flac + salto indietro raccolto'],

  // ---- FX L5 ----
  ['L5', 'FX', 1, '1.00', 'Da fermi presalto + rondata + 2 Flic + Teso con 360°', 'Da fermi: presalto + rondata + 2 flic flac + salto teso con 360°'],
  ['L5', 'FX', 2, '1.00', 'Ribaltata a una gamba + Ribaltata + flic avanti + Salto avanti carpiato', 'Ribaltata a una gamba + ribaltata + flic flac avanti + salto avanti carpiato'],
  ['L5', 'FX', 3, '1.00', 'Enjambeè cambio + chassè + Strug', 'Enjambée cambio + chassé + Strug'],
  ['L5', 'FX', 4, '1.00', '2 giri (720°) in passè', '2 giri (720°) in passé'],
  ['L5', 'FX', 4, '1.50', '2 giri (720°) NON in passè', '2 giri (720°) non in passé'],
  ['L5', 'FX', 5, '0.50', 'Valore interpretazione artistica: p. 0,50', 'Valore interpretazione artistica: p. 0,50', { isArtisticInterpretation: true }],
  ['L5', 'FX', 5, '1.00', 'Valore interpretazione artistica: p. 1,00', 'Valore interpretazione artistica: p. 1,00', { isArtisticInterpretation: true }],
  ['L5', 'FX', 5, '1.50', 'Valore interpretazione artistica: p. 1,50', 'Valore interpretazione artistica: p. 1,50', { isArtisticInterpretation: true }],
  ['L5', 'FX', 6, '1.00', 'Rondata + flic tempo + flic tempo + flic + salto indietro teso', 'Rondata + flic flac tempo + flic flac tempo + flic flac + salto indietro teso'],
  ['L5', 'FX', 6, '1.50', 'Rondata + flic tempo + flic tempo + flic + salto indietro (raccolto o Teso) con 360°', 'Rondata + flic flac tempo + flic flac tempo + flic flac + salto indietro (raccolto o teso) con 360°', {
    alternatives: [
      'Rondata + flic tempo + flic tempo + flic + salto indietro raccolto con 360°',
      'Rondata + flic tempo + flic tempo + flic + salto indietro Teso con 360°',
    ],
  }],
];

export const GOLD_BASE_GAF_2026_SKILLS: readonly Skill[] = RAW_GOLD_BASE_CELLS.map(buildBaseCell);

const GOLD_BASE_BY_ID: ReadonlyMap<string, Skill> = new Map(
  GOLD_BASE_GAF_2026_SKILLS.map((s) => [s.id, s]),
);

export function getGoldBaseSkillById(id: string): Skill | undefined {
  return GOLD_BASE_BY_ID.get(id);
}

export function getGoldBaseSkillsForApparatus(apparatus: Apparatus, level?: GoldBaseLevel): Skill[] {
  return GOLD_BASE_GAF_2026_SKILLS.filter(
    (s) => s.apparatus === apparatus && (!level || s.goldBaseMeta?.level === level),
  );
}
