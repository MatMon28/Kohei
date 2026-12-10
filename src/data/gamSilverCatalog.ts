import type {
  Apparatus,
  DifficultyLetter,
  GamBonusDefinition,
  GamSilverAgeGroup,
  GamSilverLevel,
  GamSkillMeta,
  Skill,
} from '../types';

export const GAM_SILVER_LEVELS: readonly GamSilverLevel[] = ['LA', 'LB', 'LC', 'ECCELLENZA'];

export const GAM_SILVER_AGE_GROUPS: readonly GamSilverAgeGroup[] = ['A1', 'A2', 'A3', 'J1', 'J2', 'SENIOR'];

export const GAM_SILVER_APPARATUS_BY_LEVEL: Record<GamSilverLevel, readonly Apparatus[]> = {
  LA: ['FX', 'VT', 'MT'],
  LB: ['FX', 'PH', 'VT', 'PB', 'HB', 'MT'],
  LC: ['FX', 'PH', 'VT', 'PB', 'HB', 'MT'],
  ECCELLENZA: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'],
};

const LETTER_ORDER: Record<DifficultyLetter, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9, J: 10,
};

const LETTER_VALUES: Record<DifficultyLetter, number> = {
  A: 0.1, B: 0.2, C: 0.3, D: 0.4, E: 0.5, F: 0.6, G: 0.7, H: 0.8, I: 0.9, J: 1.0,
};

type GamApp = GamSkillMeta['apparatus'];

type SilverPrepTuple = readonly [
  idSuffix: string,
  apparatus: Exclude<GamApp, 'VT' | 'MT'>,
  eg: 1 | 2 | 3 | 4,
  dv: number,
  text: string,
  expandedIt: string,
  opts?: {
    difficultyLetter?: DifficultyLetter;
    noDismount?: boolean;
    noDismountExceptLA?: boolean;
    isDismount?: boolean;
    hasLanding?: boolean;
    phVariant?: GamSkillMeta['phVariant'];
    allowedLevels?: readonly GamSilverLevel[];
    countsAsElements?: number;
  },
];

const SILVER_FX_BASE: readonly SilverPrepTuple[] = [
  // Gr. 1 - P=0.0
  ['fx-g1-candela', 'FX', 1, 0.0, 'Candela 2"', 'Candela mantenuta 2"'],
  ['fx-g1-premulinello', 'FX', 1, 0.0, 'Premulinello sx/dx', 'Premulinello sinistro o destro'],
  ['fx-g1-squadra', 'FX', 1, 0.0, 'Squadra unita o divaricata 2"', 'Squadra a gambe unite o divaricate mantenuta 2"'],
  ['fx-g1-caduta-prona', 'FX', 1, 0.0, 'Caduta avanti prona sulle mani a braccia piegate', 'Caduta avanti prona sulle mani a braccia piegate'],
  ['fx-g1-salti-prono', 'FX', 1, 0.0, 'Salti semplici con arrivo prono', 'Tutti i salti semplici con arrivo prono', { hasLanding: true }],
  ['fx-g1-salto-pennello', 'FX', 1, 0.0, 'Salto pennello', 'Salto pennello', { hasLanding: true }],
  ['fx-g1-salto-carpiato', 'FX', 1, 0.0, 'Salto in alto carpiato o carpiato divaricato', 'Salto in alto carpiato o carpiato divaricato', { hasLanding: true }],
  ['fx-g1-pennello-180', 'FX', 1, 0.0, 'Salto pennello 180°', 'Salto pennello con 180° di rotazione sull’asse longitudinale', { hasLanding: true }],
  ['fx-g1-pennello-360', 'FX', 1, 0.0, 'Salto pennello 360°', 'Salto pennello con 360° di rotazione sull’asse longitudinale', { hasLanding: true }],
  ['fx-g1-sforbiciata', 'FX', 1, 0.0, 'Sforbiciata', 'Sforbiciata', { hasLanding: true }],
  ['fx-g1-salto-cervo', 'FX', 1, 0.0, 'Salto del cervo', 'Salto del cervo', { hasLanding: true }],
  ['fx-g1-flex-gd', 'FX', 1, 0.0, 'Max flessione busto avanti g.d. 2"', 'Massima flessione del busto avanti a gambe divaricate 2"'],
  ['fx-g1-flex-gu', 'FX', 1, 0.0, 'Max flessione busto avanti g.u. 2"', 'Massima flessione del busto avanti a gambe unite 2"'],
  ['fx-g1-sfilare-prono', 'FX', 1, 0.0, 'Da max flessione div. sfilare gambe dietro arrivo prono', 'Da massima flessione divaricata sfilare le gambe dietro con arrivo prono'],
  ['fx-g1-ponte', 'FX', 1, 0.0, 'Ponte 2"', 'Ponte mantenuto 2"'],
  ['fx-g1-supino-prono', 'FX', 1, 0.0, 'Da supino 1/2 giro arrivo prono', 'Da decubito supino 1/2 giro longitudinale con arrivo prono'],
  // Gr. 2 - P=0.0
  ['fx-g2-vert-capov-gu', 'FX', 2, 0.0, 'Vert. di passaggio + capovolta avanti eretta g.u.', 'Verticale di passaggio + capovolta avanti in stazione eretta a gambe unite (uscita solo LA)', { noDismountExceptLA: true }],
  ['fx-g2-capov-saltata', 'FX', 2, 0.0, 'Capovolta avanti saltata', 'Capovolta avanti saltata (uscita solo LA)', { noDismountExceptLA: true, hasLanding: true }],
  ['fx-g2-capov-gf', 'FX', 2, 0.0, 'Capovolta avanti gambe flesse', 'Capovolta avanti a gambe flesse (no uscita)', { noDismount: true }],
  ['fx-g2-vert-capov-libero', 'FX', 2, 0.0, 'Vert. di passaggio + capovolta av. arrivo libero', 'Verticale di passaggio + capovolta avanti con arrivo libero (no uscita)', { noDismount: true }],
  // Gr. 2 - P=0.1
  ['fx-g2-ribaltata-1g', 'FX', 2, 0.1, 'Ribaltata a 1 gamba', 'Ribaltata a 1 gamba (no uscita)', { noDismount: true }],
  ['fx-g2-kip-testa', 'FX', 2, 0.1, 'Kip di testa', 'Kip di testa (no uscita)', { noDismount: true }],
  // Gr. 3 - P=0.0
  ['fx-g3-capov-ind-gf', 'FX', 3, 0.0, 'Capovolta indietro gambe flesse', 'Capovolta indietro a gambe flesse (uscita solo LA)', { noDismountExceptLA: true }],
  ['fx-g3-capov-ind-proteso', 'FX', 3, 0.0, 'Capovolta indietro braccia tese arrivo corpo proteso dietro', 'Capovolta indietro a braccia tese con arrivo a corpo proteso dietro (no uscita)', { noDismount: true }],
  ['fx-g3-ruota', 'FX', 3, 0.0, 'Ruota', 'Ruota (no uscita)', { noDismount: true }],
  ['fx-g3-rondata', 'FX', 3, 0.0, 'Rondata', 'Rondata'],
  // Gr. 3 - P=0.1
  ['fx-g3-capov-ind-vert', 'FX', 3, 0.1, 'Capovolta indietro alla verticale a braccia tese', 'Capovolta indietro alla verticale a braccia tese (no uscita)', { noDismount: true }],
];

// LA's explicitly listed CoP A elements (included in LA table)
const SILVER_FX_LA_COP_A: readonly SilverPrepTuple[] = [
  ['fx-g1-staccata-a', 'FX', 1, 0.1, 'Staccata sagittale dx/sx 2" o frontale 2"', 'Staccata sagittale destra/sinistra 2" o frontale 2" (CdP A)', { difficultyLetter: 'A', allowedLevels: ['LA'] }],
  ['fx-g1-vert-impost-a', 'FX', 1, 0.1, 'Verticale d’impostazione 2" da eretta', 'Verticale d’impostazione 2" da posizione eretta (CdP A)', { difficultyLetter: 'A', allowedLevels: ['LA'] }],
  ['fx-g1-mulinello-a', 'FX', 1, 0.1, 'Mulinello g.u. o g.d.', 'Mulinello a gambe unite o divaricate (CdP A)', { difficultyLetter: 'A', allowedLevels: ['LA'] }],
  ['fx-g1-vert-slancio-a', 'FX', 1, 0.1, 'Verticale di slancio 2"', 'Verticale di slancio mantenuta 2" (CdP A)', { difficultyLetter: 'A', allowedLevels: ['LA'] }],
  ['fx-g2-tuffo-a', 'FX', 2, 0.1, 'Tuffo', 'Tuffo (CdP A, uscita solo LA)', { difficultyLetter: 'A', allowedLevels: ['LA'], noDismountExceptLA: true, hasLanding: true }],
];

// Fungo (PH) - Silver LB / LC only (no CoP)
const SILVER_PH_FUNGO: readonly SilverPrepTuple[] = [
  ['ph-g2-mulinelli-2-7', 'PH', 2, 0.0, 'Mulinelli dal 2° al 7° (ripetibile 6 volte)', 'Mulinelli dal 2° al 7° (ripetibile fino a 6 volte, P=0.00)', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-mulinello', 'PH', 2, 0.1, 'Mulinello', 'Mulinello (1° = 0.10; 2°–7° = 0.00)', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-mulinello-thomas', 'PH', 2, 0.1, 'Mulinello thomas', 'Mulinello Thomas', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-stockli-da', 'PH', 2, 0.1, 'Stockli d A', 'Stockli d A', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-tedesco-pelle', 'PH', 2, 0.1, 'Tedesco (Pelle)', 'Tedesco (Pelle)', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-russo-180', 'PH', 2, 0.1, 'Russo 180°', 'Russo 180° (intervallato da almeno 1 mulinello)', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-half-pivot', 'PH', 2, 0.1, '1/2 pivot (n° indef. mulinelli)', '1/2 pivot con numero indefinito di mulinelli', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'] }],
  ['ph-g2-russo-360', 'PH', 2, 0.2, 'Russo 360°', 'Russo 360° (solo LC; intervallato da almeno 1 mulinello)', { phVariant: 'FUNGHETTO', allowedLevels: ['LC'] }],
  ['ph-g2-full-pivot', 'PH', 2, 0.2, '1 pivot (n° indef. mulinelli)', '1 pivot con numero indefinito di mulinelli (solo LC)', { phVariant: 'FUNGHETTO', allowedLevels: ['LC'] }],
  ['ph-g4-usc-spinta-dietro', 'PH', 4, 0.0, 'Mulinello e spingere dietro per saltare a terra', 'Mulinello e spingere dietro per saltare a terra (Uscita)', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'], isDismount: true, hasLanding: true }],
  ['ph-g4-usc-tedesco', 'PH', 4, 0.1, 'Mulinello 1/4 giro + scavalcare 3/4 rot. (Tedesco)', 'Mulinello con 1/4 giro e scavalcare il fungo con cambio di fronte 3/4 rotazione (Tedesco, Uscita)', { phVariant: 'FUNGHETTO', allowedLevels: ['LB', 'LC'], isDismount: true, hasLanding: true }],
];

// Parallele Pari (PB) - Silver LB / LC (shared base with Eccellenza)
const SILVER_PB_BASE: readonly SilverPrepTuple[] = [
  // Gr. 1 - P=0.0
  ['pb-g1-oscill-brach', 'PB', 1, 0.0, 'Oscill. completa brachiale av/d o d/av', 'Oscillazione completa brachiale avanti-dietro o dietro-avanti'],
  ['pb-g1-rouleau', 'PB', 1, 0.0, 'Capovolta indietro da sosp. brachiale (rouleau)', 'Capovolta indietro da sospensione brachiale (rouleau)'],
  ['pb-g1-kip-brach-gd', 'PB', 1, 0.0, 'Kip brachiale o Colpo di petto a g.d.', 'Kip brachiale o Colpo di petto a gambe divaricate'],
  ['pb-g1-slanciapp-d', 'PB', 1, 0.0, 'Slanciappoggio dietro', 'Slanciappoggio dietro'],
  // Gr. 1 - P=0.1
  ['pb-g1-kip-brach-gu', 'PB', 1, 0.1, 'Kip brachiale g.u.', 'Kip brachiale a gambe unite'],
  ['pb-g1-slanciapp-d-orizz', 'PB', 1, 0.1, 'Slanciappoggio dietro all’orizzontale', 'Slanciappoggio dietro all’orizzontale'],
  // Gr. 2 - P=0.0
  ['pb-g2-terra-appoggio', 'PB', 2, 0.0, 'Da terra salire in appoggio braccia tese', 'Da terra salire in appoggio a braccia tese'],
  ['pb-g2-squadra-gu-gf', 'PB', 2, 0.0, 'Squadra g.u. e flesse 2"', 'Squadra a gambe unite e flesse 2"'],
  ['pb-g2-capov-av-gd', 'PB', 2, 0.0, 'Capovolta avanti g.d.', 'Capovolta avanti a gambe divaricate'],
  ['pb-g2-battuta-gd', 'PB', 2, 0.0, 'Battuta g.d. sugli staggi + riunire + oscill. dietro', 'Battuta a gambe divaricate sugli staggi + riunire + oscillazione dietro'],
  ['pb-g2-squadra-gd-riunire', 'PB', 2, 0.0, 'Da squadra g.d. 2" riunire dietro + oscill. avanti', 'Da squadra a gambe divaricate 2" riunire dietro + oscillazione avanti'],
  ['pb-g2-oscill-app-orizz', 'PB', 2, 0.0, 'Oscill. completa in appoggio all’orizzontale', 'Oscillazione completa in appoggio all’orizzontale'],
  ['pb-g2-vert-omeri', 'PB', 2, 0.0, 'Verticale sugli omeri 2"', 'Verticale sugli omeri 2"'],
  ['pb-g2-oscill-av-sedia-est', 'PB', 2, 0.0, 'Oscill. avanti con sedia esterna', 'Oscillazione avanti con sedia esterna'],
  ['pb-g2-sedia-est-riunire', 'PB', 2, 0.0, 'Da sedia esterna riunire + oscill. dietro', 'Da sedia esterna riunire + oscillazione dietro'],
  ['pb-g2-sedia-est-cf', 'PB', 2, 0.0, 'Da sedia esterna cambio di fronte', 'Da sedia esterna cambio di fronte'],
  // Gr. 2 - P=0.1
  ['pb-g2-cambio-esterno', 'PB', 2, 0.1, 'Cambio Esterno', 'Cambio Esterno'],
  ['pb-g2-cambio-interno', 'PB', 2, 0.1, 'Cambio Interno', 'Cambio Interno'],
  ['pb-g2-squadra-vert-omeri', 'PB', 2, 0.1, 'Da squadra 2" salire in verticale sugli omeri 2"', 'Da squadra 2" salire in verticale sugli omeri 2"'],
  // Gr. 3 - P=0.0
  ['pb-g3-kip-lunga-gd', 'PB', 3, 0.0, 'Kip lunga a g.d.', 'Kip lunga a gambe divaricate'],
  ['pb-g3-kip-breve-gd', 'PB', 3, 0.0, 'Kip breve a g.d.', 'Kip breve a gambe divaricate'],
  ['pb-g3-tempo-kippe-brach', 'PB', 3, 0.0, 'Tempo kippe breve -> sosp. semirovesciata -> sosp. brachiale', 'Tempo kippe breve -> sospensione semirovesciata -> sospensione lunga gambe flesse -> 1/2 oscillazione dietro -> sospensione brachiale'],
  // Gr. 3 - P=0.1
  ['pb-g3-tempo-kippe-appoggio', 'PB', 3, 0.1, 'Tempo kippe breve -> ... -> appoggio a braccia tese', 'Tempo kippe breve -> sospensione semirovesciata -> sospensione lunga gambe flesse -> 1/2 oscillazione dietro -> arrivo all’appoggio a braccia tese'],
  ['pb-g3-kip-breve', 'PB', 3, 0.1, 'Kip breve', 'Kip breve'],
  // Gr. 4 - P=0.0
  ['pb-g4-usc-orizz-spost', 'PB', 4, 0.0, 'Oscill. dietro all’orizzontale spostamento laterale', 'Oscillazione dietro all’orizzontale con spostamento laterale (Uscita)', { isDismount: true, hasLanding: true }],
  ['pb-g4-usc-av-half-est', 'PB', 4, 0.0, 'Oscill. avanti uscire 1/2 giro esterno', 'Oscillazione avanti uscire con 1/2 giro esterno (Uscita)', { isDismount: true, hasLanding: true }],
  ['pb-g4-usc-vert-spost', 'PB', 4, 0.0, 'Oscill. dietro alla verticale spostamento laterale', 'Oscillazione dietro alla verticale con spostamento laterale (Uscita)', { isDismount: true, hasLanding: true }],
  // Gr. 4 - P=0.1
  ['pb-g4-salto-av-racc', 'PB', 4, 0.1, 'Salto avanti raccolto', 'Salto avanti raccolto (Uscita)', { isDismount: true, hasLanding: true }],
  ['pb-g4-salto-d-racc', 'PB', 4, 0.1, 'Salto dietro raccolto', 'Salto dietro raccolto (Uscita)', { isDismount: true, hasLanding: true }],
];

// Sbarra Bassa (HB) - Silver LB / LC
const SILVER_HB_LOW: readonly SilverPrepTuple[] = [
  // Gr. 1 - P=0.0
  ['hb-g1-fucs', 'HB', 1, 0.0, 'Fucs', 'Fucs'],
  ['hb-g1-infilata-dorsale', 'HB', 1, 0.0, 'Da sosp. infilare gambe tese -> sosp. dorsale', 'Dalla sospensione infilare gambe tese -> sospensione dorsale'],
  ['hb-g1-dorsale-squadra', 'HB', 1, 0.0, 'Da sosp. dorsale risalire a squadra in sosp. 2"', 'Dalla sospensione dorsale risalire a squadra in sospensione 2"'],
  // Gr. 2 - P=0.1
  ['hb-g2-infilata-staccata', 'HB', 2, 0.1, 'Da terra/fucs/slancio avanti infilata e staccata alla sospensione', 'Da terra/fucs/slancio avanti infilata e staccata alla sospensione'],
  // Gr. 3 - P=0.0
  ['hb-g3-capov-ind-terra', 'HB', 3, 0.0, 'Da terra capovolta indietro in appoggio (anche con spinta)', 'Da terra capovolta indietro in appoggio (anche con spinta)'],
  ['hb-g3-bascule', 'HB', 3, 0.0, 'Bascule', 'Bascule'],
  ['hb-g3-giro-addom-ind', 'HB', 3, 0.0, 'Giro addominale indietro', 'Giro addominale indietro'],
  ['hb-g3-infilata-1g-popl', 'HB', 3, 0.0, 'Infilata 1 gamba presa poplitea + salita appoggio', 'Infilata 1 gamba presa poplitea + salita in appoggio'],
  ['hb-g3-giro-addom-stacc', 'HB', 3, 0.0, 'Giro addominale staccato', 'Giro addominale staccato'],
  ['hb-g3-infilata-1g-app', 'HB', 3, 0.0, 'Infilata 1 gamba in appoggio', 'Infilata 1 gamba in appoggio'],
  ['hb-g3-capov-orizz', 'HB', 3, 0.0, 'Capovolta all’orizzontale', 'Capovolta all’orizzontale'],
  ['hb-g3-giro-pianta-ind', 'HB', 3, 0.0, 'Giro di pianta indietro g.d./g.u.', 'Giro di pianta indietro a gambe divaricate o unite'],
  ['hb-g3-giro-av-div-sag', 'HB', 3, 0.0, 'Giro avanti gambe divaricate sag.', 'Giro avanti a gambe divaricate sagittalmente'],
  ['hb-g3-giro-addom-av', 'HB', 3, 0.0, 'Giro addominale avanti (ochetta)', 'Giro addominale avanti (ochetta)'],
  ['hb-g3-giro-d-div-sag', 'HB', 3, 0.0, 'Giro dietro gambe divaricate sag.', 'Giro dietro a gambe divaricate sagittalmente'],
  ['hb-g3-sottoentrare-1g', 'HB', 3, 0.0, 'Sottoentrare/sottouscire 1 gamba', 'Sottoentrare/sottouscire 1 gamba'],
  ['hb-g3-giro-addom-av-gf', 'HB', 3, 0.0, 'Giro addominale avanti gambe flesse', 'Giro addominale avanti a gambe flesse'],
  ['hb-g3-cf-sottouscita-1g', 'HB', 3, 0.0, 'Cambio di fronte con sottouscita 1 gamba', 'Cambio di fronte con sottouscita 1 gamba'],
  // Gr. 3 - P=0.1
  ['hb-g3-kip-lunga', 'HB', 3, 0.1, 'Kip lunga', 'Kip lunga'],
  ['hb-g3-kip-breve', 'HB', 3, 0.1, 'Kip breve', 'Kip breve'],
  ['hb-g3-kip-dorsale', 'HB', 3, 0.1, 'Kip dorsale', 'Kip dorsale'],
  ['hb-g3-infilata-gu', 'HB', 3, 0.1, 'Infilata g.u.', 'Infilata a gambe unite'],
  ['hb-g3-giro-stalder', 'HB', 3, 0.1, 'Giro stalder', 'Giro stalder'],
  // Gr. 4 - P=0.0
  ['hb-g4-guizzo', 'HB', 4, 0.0, 'Guizzo (anche 1/2 giro)', 'Guizzo (anche con 1/2 giro, Uscita)', { isDismount: true, hasLanding: true }],
  ['hb-g4-slancio-ind-salto', 'HB', 4, 0.0, 'Dall’appoggio slancio indietro all’orizzontale e salto a terra', 'Dall’appoggio slancio indietro all’orizzontale e salto a terra (Uscita)', { isDismount: true, hasLanding: true }],
  // Gr. 4 - P=0.1
  ['hb-g4-fioretto', 'HB', 4, 0.1, 'Fioretto g.d./g.u. (anche 1/2 giro)', 'Fioretto a gambe divaricate/unite (anche 1/2 giro, Uscita)', { isDismount: true, hasLanding: true }],
  ['hb-g4-infilata-gu-salto', 'HB', 4, 0.1, 'Infilata g.u. e salto a terra', 'Infilata a gambe unite e salto a terra (Uscita)', { isDismount: true, hasLanding: true }],
];

// Eccellenza "CdP Silver" Preparatory elements
const ECCELLENZA_FX_PREP: readonly SilverPrepTuple[] = SILVER_FX_BASE.map(([id, app, eg, dv, text, expandedIt, opts]) => {
  const noDismount = Boolean(opts?.noDismount || opts?.noDismountExceptLA);
  return [
    id,
    app,
    eg,
    dv,
    text,
    noDismount ? `${expandedIt.replace(/ \(uscita solo LA\)/i, '')} (no uscita in Eccellenza)` : expandedIt,
    {
      ...opts,
      noDismount,
      noDismountExceptLA: undefined,
      allowedLevels: ['ECCELLENZA'] as const,
    },
  ] as const;
});

const ECCELLENZA_PB_PREP: readonly SilverPrepTuple[] = [
  ...SILVER_PB_BASE.map(([id, app, eg, dv, text, expandedIt, opts]) => [
    id,
    app,
    eg,
    dv,
    text,
    expandedIt,
    { ...opts, allowedLevels: ['ECCELLENZA'] as const },
  ] as const),
  ['pb-g2-dietrofront-orizz', 'PB', 2, 0.1, 'Dietro-front all’orizzontale', 'Dietro-front all’orizzontale (non ric. sotto orizz.)', { allowedLevels: ['ECCELLENZA'] }],
];

const ECCELLENZA_OTHER_PREP: readonly SilverPrepTuple[] = [
  // PH - Cavallo SENZA Maniglie (solo A3)
  ['ph-csm-g2-2mul-long', 'PH', 2, 0.0, '2° mulinello longitudinale', '2° mulinello longitudinale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-2mul-tf', 'PH', 2, 0.0, '2° mulinello trasv. frontale', '2° mulinello trasversale frontale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-2mul-td', 'PH', 2, 0.0, '2° mulinello trasv. dorsale', '2° mulinello trasversale dorsale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-2mul-th-long', 'PH', 2, 0.0, '2° mulinello Thomas long.', '2° mulinello Thomas longitudinale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-2mul-th-trasv', 'PH', 2, 0.0, '2° mulinello Thomas trasv.', '2° mulinello Thomas trasversale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-3mul-long', 'PH', 2, 0.0, '3° mulinello longitudinale', '3° mulinello longitudinale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-3mul-tf', 'PH', 2, 0.0, '3° mulinello trasv. frontale', '3° mulinello trasversale frontale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-3mul-td', 'PH', 2, 0.0, '3° mulinello trasv. dorsale', '3° mulinello trasversale dorsale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-3mul-th-long', 'PH', 2, 0.0, '3° mulinello Thomas long.', '3° mulinello Thomas longitudinale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-3mul-th-trasv', 'PH', 2, 0.0, '3° mulinello Thomas trasv.', '3° mulinello Thomas trasversale (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-mul-14-in', 'PH', 2, 0.0, 'Mulinello 1/4 entrata', 'Mulinello con 1/4 rotazione in entrata (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-mul-14-out', 'PH', 2, 0.0, 'Mulinello 1/4 uscita', 'Mulinello con 1/4 rotazione in uscita (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-half-pivot', 'PH', 2, 0.1, '1/2 Pivot', '1/2 Pivot (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-full-pivot', 'PH', 2, 0.2, '1 Pivot', '1 Pivot (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g2-mul-centro', 'PH', 2, 0.2, 'Mulinello centrale tra nastri', 'Mulinello centrale tra i nastri (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g3-trasp-long-33', 'PH', 3, 0.2, 'Trasporto long. 3/3', 'Trasporto longitudinale 3/3 (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g3-trasp-trasv-av', 'PH', 3, 0.3, 'Trasporto trasv. 3/3 Avanti', 'Trasporto trasversale 3/3 avanti (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g3-trasp-trasv-di', 'PH', 3, 0.3, 'Trasporto trasv. 3/3 Dietro', 'Trasporto trasversale 3/3 dietro (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-csm-g4-usc-long-14', 'PH', 4, 0.0, 'Uscita base 1: da mul. long. 1/4 giro a terra', 'Da mulinello longitudinale superare cavallo con 1/4 giro a terra (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['ph-csm-g4-usc-td', 'PH', 4, 0.0, 'Uscita base 2: mul. trasv. dors. superare cavallo', 'Mulinello trasversale dorsale, superare cavallo e saltare a terra (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['ph-csm-g4-usc-tf', 'PH', 4, 0.0, 'Uscita base 3: mul. trasv. front. spingere dietro', 'Mulinello trasversale frontale, spingere dietro a terra (CSM A3)', { phVariant: 'CSM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],

  // PH - Cavallo CON Maniglie (CCM)
  ['ph-ccm-g1-oscill-sempl', 'PH', 1, 0.0, 'Oscill. semplice front. o dors.', 'Oscillazione semplice frontale o dorsale (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g1-oscill-compl', 'PH', 1, 0.0, 'Oscill. completa front. o dors.', 'Oscillazione completa frontale o dorsale (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g1-oscill-alt', 'PH', 1, 0.0, 'Oscill. alternata front. o dors.', 'Oscillazione alternata frontale o dorsale (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g1-tcheque-pend', 'PH', 1, 0.0, 'Tchequè pendolare', 'Tchequè pendolare (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g1-preforbice', 'PH', 1, 0.1, 'Pre-forbice front./dors.', 'Pre-forbice frontale o dorsale (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g2-mul-man-1g', 'PH', 2, 0.1, 'Mulinello sulle maniglie con 1 gamba sopra', 'Mulinello sulle maniglie con 1 gamba sopra (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g3-trasp-pend', 'PH', 3, 0.0, 'Trasporto pendolare sella-groppa / groppa-sella', 'Trasporto pendolare sella-groppa o groppa-sella (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'] }],
  ['ph-ccm-g4-usc-pend-1', 'PH', 4, 0.0, 'Uscita pendolare / pre-forbice (1)', 'Uscita pendolare o pre-forbice base 1 (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['ph-ccm-g4-usc-pend-2', 'PH', 4, 0.0, 'Uscita pendolare / pre-forbice (2)', 'Uscita pendolare o pre-forbice base 2 (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['ph-ccm-g4-usc-pend-3', 'PH', 4, 0.0, 'Uscita pendolare / pre-forbice (3)', 'Uscita pendolare o pre-forbice base 3 (CCM)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['ph-ccm-g4-mul-punta-salto', 'PH', 4, 0.1, '1 mul. trasv. front./dors. in punta e salto a terra', '1 mulinello trasversale frontale/dorsale in punta e salto a terra (CCM, Uscita)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['ph-ccm-g4-perno-inv-sup', 'PH', 4, 0.1, 'Perno/Stockli inverso + superare cavallo', 'Perno/Stockli inverso + superare il cavallo (CCM, Uscita)', { phVariant: 'CCM', allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],

  // SR - Anelli
  ['sr-g1-oscill-compl', 'SR', 1, 0.0, 'Oscill. completa av/d o d/av', 'Oscillazione completa avanti-dietro o dietro-avanti', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g1-squadra-capov-vert', 'SR', 1, 0.0, 'Capovolgimento da squadra a vert. sosp.', 'Capovolgimento da squadra a verticale in sospensione', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g1-salita-vert-sosp', 'SR', 1, 0.0, 'Salita a vert. sosp.', 'Salita a verticale in sospensione', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g1-discesa-sosp-dors', 'SR', 1, 0.0, 'Discesa a sosp. dors.', 'Discesa a sospensione dorsale', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g1-risalita-sosp-dors', 'SR', 1, 0.0, 'Risalita da sosp. dors.', 'Risalita da sospensione dorsale', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g1-honma-gf', 'SR', 1, 0.1, 'Honma gambe flesse', 'Honma a gambe flesse', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g2-entrata-carpea', 'SR', 2, 0.0, 'Entrata carpea', 'Entrata carpea', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g2-orizz-sosp-dors', 'SR', 2, 0.0, 'Orizz. sosp. dors. g.d. 2"', 'Orizzontale in sospensione dorsale a gambe divaricate 2"', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g2-orizz-sosp-supina', 'SR', 2, 0.0, 'Orizz. sosp. supina g.d. 2"', 'Orizzontale in sospensione supina a gambe divaricate 2"', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g2-discesa-lenta-vert', 'SR', 2, 0.0, 'Discesa lenta da vert. tesa', 'Discesa lenta da verticale tesa', { allowedLevels: ['ECCELLENZA'] }],
  ['sr-g4-abbandono', 'SR', 4, 0.0, 'Abbandono da oscill. dietro', 'Abbandono da oscillazione dietro e salto a terra (Uscita)', { allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],

  // HB - Sbarra Alta (260 cm)
  ['hb-g1-3oscill', 'HB', 1, 0.0, '3 oscill. complete (3 elem.)', '3 oscillazioni complete (conteggio 3 elementi)', { allowedLevels: ['ECCELLENZA'], countsAsElements: 3 }],
  ['hb-g1-fucs', 'HB', 1, 0.0, 'Fucs', 'Fucs', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g1-cf-mista', 'HB', 1, 0.0, 'Cambio fronte presa mista', 'Cambio di fronte presa mista', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g1-cf-succ-sbarra', 'HB', 1, 0.0, 'Cambio fronte cambio succ. altezza sbarra', 'Cambio di fronte con cambio successivo all’altezza sbarra', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g1-infilata-dors', 'HB', 1, 0.0, 'Infilata a sosp. dorsale', 'Infilata a sospensione dorsale', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g1-dors-squadra', 'HB', 1, 0.0, 'Risalita a squadra sosp. 2"', 'Risalita a squadra in sospensione 2"', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g1-slanciapp', 'HB', 1, 0.1, 'Slanciappoggio / presa slancio', 'Slanciappoggio o presa di slancio', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g1-cf-succ-45', 'HB', 1, 0.1, 'Cambio fronte cambio succ. 45°', 'Cambio di fronte con cambio successivo a 45°', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g2-sl-orizz', 'HB', 2, 0.0, 'Slancio av/d cambio impugn. all’orizz.', 'Slancio avanti/dietro con cambio impugnature all’orizzontale', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g2-sl-d-vert', 'HB', 2, 0.1, 'Slancio dietro cambio palm/dors alla vert.', 'Slancio dietro con cambio palmare/dorsale alla verticale', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g2-infilata-staccata', 'HB', 2, 0.1, 'Infilata e staccata alla sosp.', 'Infilata e staccata alla sospensione', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-bascule', 'HB', 3, 0.0, 'Bascule', 'Bascule', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-infilata-1g', 'HB', 3, 0.0, 'Infilata 1g poplitea/appoggio', 'Infilata 1 gamba presa poplitea o in appoggio', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giri-div', 'HB', 3, 0.0, 'Giri divaricati av/d', 'Giri divaricati avanti/dietro', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-sottoentrare', 'HB', 3, 0.0, 'Sottoentrare / sottouscire', 'Sottoentrare / sottouscire', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-cf-sottouscita', 'HB', 3, 0.0, 'Cambio fronte sottouscita', 'Cambio di fronte con sottouscita', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giro-addom-d', 'HB', 3, 0.0, 'Giro addom. dietro', 'Giro addominale dietro', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giro-addom-stacc', 'HB', 3, 0.0, 'Giro addom. staccato', 'Giro addominale staccato', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giro-addom-av', 'HB', 3, 0.0, 'Giro addom. avanti', 'Giro addominale avanti (ochetta)', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giro-addom-av-gf', 'HB', 3, 0.0, 'Giro addom. av. gambe flesse', 'Giro addominale avanti a gambe flesse', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-capov-orizz', 'HB', 3, 0.0, 'Capovolta all’orizz.', 'Capovolta all’orizzontale', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giro-pianta-d', 'HB', 3, 0.0, 'Giro pianta dietro', 'Giro di pianta dietro', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-discesa-capov-av', 'HB', 3, 0.0, 'Discesa lenta capov. av.', 'Discesa lenta capovolta avanti', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-salita-capov-d', 'HB', 3, 0.0, 'Salita capov. d da sosp. ferma', 'Salita capovolta dietro da sospensione ferma', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-kip-lunga', 'HB', 3, 0.1, 'Kip lunga', 'Kip lunga', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-kip-breve', 'HB', 3, 0.1, 'Kip breve', 'Kip breve', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-kip-dorsale', 'HB', 3, 0.1, 'Kip dorsale', 'Kip dorsale', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-infilata-gu', 'HB', 3, 0.1, 'Infilata g.u.', 'Infilata a gambe unite', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g3-giro-stalder', 'HB', 3, 0.1, 'Giro stalder', 'Giro stalder', { allowedLevels: ['ECCELLENZA'] }],
  ['hb-g4-salto-oscill-d', 'HB', 4, 0.0, 'Salto a terra da oscill. dietro', 'Salto a terra da oscillazione dietro (Uscita)', { allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['hb-g4-fioretto', 'HB', 4, 0.1, 'Fioretto anche 1/2 giro', 'Fioretto anche con 1/2 giro (Uscita)', { allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
  ['hb-g4-salto-racc-d', 'HB', 4, 0.1, 'Salto raccolto dietro', 'Salto raccolto dietro (Uscita)', { allowedLevels: ['ECCELLENZA'], isDismount: true, hasLanding: true }],
];

// LA / LB / LC Vault table (verified from pag_53.png)
type SilverVaultTuple = readonly [
  idSuffix: string,
  group: 'P' | 'A' | 'B' | 'D',
  text: string,
  dv: number,
  allowedLevels: readonly ('LA' | 'LB' | 'LC')[],
  bonusHighlightedLevels?: readonly ('LA' | 'LB' | 'LC')[],
];

const SILVER_VT_GROUP_NUM: Record<'P' | 'A' | 'B' | 'D', 1 | 2 | 4 | undefined> = {
  P: undefined, A: 1, B: 2, D: 4,
};

const SILVER_VAULTS: readonly SilverVaultTuple[] = [
  ['vt-p-pennello', 'P', 'Pennello', 0.4, ['LA']],
  ['vt-p-capovolta-saltata', 'P', 'Capovolta saltata', 0.6, ['LA']],
  ['vt-p-tuffo', 'P', 'Tuffo', 0.8, ['LA']],
  ['vt-p-verticale-schiena', 'P', 'Verticale e cado di schiena', 1.2, ['LA']],
  ['vt-p-ruota-laterale', 'P', 'Ruota con arrivo laterale', 1.2, ['LA']],
  ['vt-p-flic-avanti', 'P', 'Flic Avanti', 1.6, ['LA'], ['LA']],
  ['vt-a-ribaltata', 'A', 'Ribaltata', 1.2, ['LB', 'LC'], ['LB', 'LC']],
  ['vt-a-rovesciamento-lat', 'A', 'Rovesciamento laterale con 1/4 avv. dx/sx', 1.2, ['LB', 'LC']],
  ['vt-b-tsukahara-racc', 'B', 'Tsukahara raccolto', 1.8, ['LC'], ['LC']],
  ['vt-b-tsukahara-carp', 'B', 'Tsukahara carpiato', 2.0, ['LC']],
  ['vt-b-ruota-av-racc', 'B', 'Ruota 1/4 giro e salto av. Raccolto', 2.0, ['LC']],
  ['vt-d-rondata-flic', 'D', 'Rondata Flic', 1.2, ['LC']],
  ['vt-d-yurchenko-racc', 'D', 'Yurchenko raccolto', 1.8, ['LC']],
  ['vt-d-yurchenko-carp', 'D', 'Yurchenko carpiato', 2.0, ['LC']],
];

// LA / LB / LC Mini Trampolino table (verified from pag_61.png)
type MtBonusKey = 'LA' | 'LB_A1_A2' | 'LB_A3_J_S' | 'LC_A1_A2' | 'LC_A3_J_S';

type MtTuple = readonly [
  idSuffix: string,
  mtMatrix: 1 | 2 | 3 | 4,
  text: string,
  dv: number,
  allowedLevels: readonly ('LA' | 'LB' | 'LC')[],
  bonusHighlightedLevels?: readonly MtBonusKey[],
];

const SILVER_MT_JUMPS: readonly MtTuple[] = [
  // Matrice 1
  ['mt-m1-pennello', 1, 'Pennello', 0.4, ['LA', 'LB']],
  ['mt-m1-pennello-racc', 1, 'Pennello Raccolto', 0.6, ['LA', 'LB']],
  ['mt-m1-pennello-carp-div', 1, 'Pennello carpio divaricato', 0.6, ['LA', 'LB']],
  ['mt-m1-pennello-180', 1, 'Pennello 180° AL', 0.8, ['LA', 'LB']],
  ['mt-m1-pennello-360', 1, 'Pennello 360° AL', 1.0, ['LA', 'LB']],
  ['mt-m1-flic-avanti', 1, 'Flic Flac avanti', 1.2, ['LA', 'LB'], ['LA', 'LB_A1_A2']],
  // Matrice 2
  ['mt-m2-capovolta-saltata', 2, 'Capovolta saltata', 0.6, ['LA']],
  ['mt-m2-tuffo', 2, 'Tuffo', 0.8, ['LA']],
  ['mt-m2-verticale-supino', 2, 'Verticale con arrivo supino', 0.8, ['LA']],
  ['mt-m2-av-racc', 2, 'Salto giro avanti RACCOLTO', 1.4, ['LB', 'LC'], ['LB_A1_A2']],
  ['mt-m2-av-carp', 2, 'Salto giro avanti CARPIATO', 1.6, ['LB', 'LC']],
  ['mt-m2-av-teso', 2, 'Salto giro avanti TESO', 2.0, ['LB', 'LC'], ['LB_A3_J_S', 'LC_A1_A2']],
  // Matrice 3
  ['mt-m3-av-racc-180', 3, 'Salto giro avanti RACCOLTO 180° AL', 1.8, ['LB', 'LC']],
  ['mt-m3-av-carp-180', 3, 'Salto giro avanti CARPIATO 180° AL', 2.0, ['LB', 'LC']],
  ['mt-m3-av-teso-180', 3, 'Salto giro avanti TESO 180° AL', 2.2, ['LC']],
  ['mt-m3-av-racc-360', 3, 'Salto giro avanti RACCOLTO 360° AL', 2.2, ['LC']],
  ['mt-m3-av-teso-360', 3, 'Salto giro avanti TESO 360° AL', 2.4, ['LC'], ['LC_A3_J_S']],
  // Matrice 4
  ['mt-m4-rond-flic-ind', 4, 'Rondata + Flic Flac indietro', 1.4, ['LB', 'LC'], ['LB_A3_J_S']],
  ['mt-m4-rond-d-racc', 4, 'Rondata + salto giro dietro RACCOLTO', 1.6, ['LB', 'LC']],
  ['mt-m4-rond-d-carp', 4, 'Rondata + salto giro dietro CARPIATO', 1.8, ['LB', 'LC']],
  ['mt-m4-rond-d-teso', 4, 'Rondata + salto giro dietro TESO', 2.0, ['LB', 'LC'], ['LC_A1_A2']],
  ['mt-m4-rond-d-teso-180', 4, 'Rondata + salto giro dietro TESO 180° AL', 2.2, ['LC']],
  ['mt-m4-rond-d-teso-360', 4, 'Rondata + salto giro dietro TESO 360° AL', 2.4, ['LC'], ['LC_A3_J_S']],
];

function buildSilverPrepSkill(
  tuple: SilverPrepTuple,
  program: 'SILVER_FREE' | 'SILVER_ECCELLENZA',
  defaultLevels: readonly GamSilverLevel[],
): Skill {
  const [idSuffix, apparatus, elementGroup, dv, text, expandedIt, opts] = tuple;
  const allowedLevels = opts?.allowedLevels ? [...opts.allowedLevels] : [...defaultLevels];
  const prefix = program === 'SILVER_ECCELLENZA' ? 'ECC' : 'P';
  return {
    id: `gam-silver:2026:${prefix}:${idSuffix}`,
    source: 'FGI_GAM_SILVER_2026',
    discipline: 'MAG',
    apparatus,
    codeNumber: opts?.difficultyLetter ? `CdP ${opts.difficultyLetter}` : `P ${dv.toFixed(1).replace('.', ',')}`,
    elementGroup,
    nameEn: text,
    nameIt: text,
    ...(opts?.difficultyLetter ? { difficultyLetter: opts.difficultyLetter } : {}),
    difficultyValue: dv,
    isDismount: opts?.isDismount ?? (elementGroup === 4 && !opts?.noDismount),
    hasLanding: opts?.hasLanding ?? false,
    shorthandSvgPath: null,
    gamMeta: {
      program,
      kind: 'PREP',
      apparatus,
      elementGroup,
      ...(opts?.noDismount ? { noDismount: true } : {}),
      ...(opts?.noDismountExceptLA ? { noDismountExceptLA: true } : {}),
      ...(opts?.phVariant ? { phVariant: opts.phVariant } : {}),
      ...(opts?.countsAsElements ? { countsAsElements: opts.countsAsElements } : {}),
      allowedLevels,
      expandedIt,
    },
    tags: [
      'GAM_SILVER',
      program === 'SILVER_ECCELLENZA' ? 'ECCELLENZA' : 'PREP',
      `EG${elementGroup}`,
    ],
    createdAt: '',
  };
}

function buildSilverVault(tuple: SilverVaultTuple): Skill {
  const [idSuffix, vaultGroup, text, dv, allowedLevels, bonusHighlightedLevels] = tuple;
  const eg = SILVER_VT_GROUP_NUM[vaultGroup];
  return {
    id: `gam-silver:2026:VT:${idSuffix}`,
    source: 'FGI_GAM_SILVER_2026',
    discipline: 'MAG',
    apparatus: 'VT',
    codeNumber: `Gr.${vaultGroup} · ${dv.toFixed(1).replace('.', ',')}`,
    ...(eg !== undefined ? { elementGroup: eg } : {}),
    nameEn: text,
    nameIt: text,
    difficultyValue: dv,
    isDismount: false,
    hasLanding: true,
    shorthandSvgPath: null,
    gamMeta: {
      program: 'SILVER_FREE',
      kind: 'VAULT',
      apparatus: 'VT',
      vaultGroup,
      allowedLevels: [...allowedLevels],
      ...(bonusHighlightedLevels ? { bonusHighlightedLevels: [...bonusHighlightedLevels] } : {}),
      expandedIt: `${text} (Gruppo ${vaultGroup}, Valore ${dv.toFixed(1).replace('.', ',')})`,
    },
    tags: ['GAM_SILVER', 'VT', `GR_${vaultGroup}`],
    createdAt: '',
  };
}

function buildSilverMtJump(tuple: MtTuple): Skill {
  const [idSuffix, mtMatrix, text, dv, allowedLevels, bonusHighlightedLevels] = tuple;
  return {
    id: `gam-silver:2026:MT:${idSuffix}`,
    source: 'FGI_GAM_SILVER_2026',
    discipline: 'MAG',
    apparatus: 'MT',
    codeNumber: `M${mtMatrix} · ${dv.toFixed(1).replace('.', ',')}`,
    nameEn: text,
    nameIt: text,
    difficultyValue: dv,
    isDismount: false,
    hasLanding: true,
    shorthandSvgPath: null,
    gamMeta: {
      program: 'SILVER_FREE',
      kind: 'MT_JUMP',
      apparatus: 'MT',
      mtMatrix,
      allowedLevels: [...allowedLevels],
      ...(bonusHighlightedLevels ? { bonusHighlightedLevels: [...bonusHighlightedLevels] } : {}),
      expandedIt: `${text} (Matrice ${mtMatrix}, Valore ${dv.toFixed(1).replace('.', ',')})`,
    },
    tags: ['GAM_SILVER', 'MT', `MAT_${mtMatrix}`],
    createdAt: '',
  };
}

export const GAM_SILVER_2026_SKILLS: readonly Skill[] = [
  ...SILVER_FX_BASE.map((t) => buildSilverPrepSkill(t, 'SILVER_FREE', ['LA', 'LB', 'LC'])),
  ...SILVER_FX_LA_COP_A.map((t) => buildSilverPrepSkill(t, 'SILVER_FREE', ['LA'])),
  ...SILVER_PH_FUNGO.map((t) => buildSilverPrepSkill(t, 'SILVER_FREE', ['LB', 'LC'])),
  ...SILVER_PB_BASE.map((t) => buildSilverPrepSkill(t, 'SILVER_FREE', ['LB', 'LC'])),
  ...SILVER_HB_LOW.map((t) => buildSilverPrepSkill(t, 'SILVER_FREE', ['LB', 'LC'])),
  ...SILVER_VAULTS.map(buildSilverVault),
  ...SILVER_MT_JUMPS.map(buildSilverMtJump),
  ...ECCELLENZA_FX_PREP.map((t) => buildSilverPrepSkill(t, 'SILVER_ECCELLENZA', ['ECCELLENZA'])),
  ...ECCELLENZA_PB_PREP.map((t) => buildSilverPrepSkill(t, 'SILVER_ECCELLENZA', ['ECCELLENZA'])),
  ...ECCELLENZA_OTHER_PREP.map((t) => buildSilverPrepSkill(t, 'SILVER_ECCELLENZA', ['ECCELLENZA'])),
];

const SILVER_SKILL_BY_ID = new Map(GAM_SILVER_2026_SKILLS.map((s) => [s.id, s]));

type SilverBonusTuple = readonly [
  id: string,
  apparatus: 'FX' | 'PH' | 'PB' | 'HB',
  group: string,
  labelIt: string,
  valueNote: string,
  allowedLevels: readonly ('LA' | 'LB' | 'LC')[],
  phVariant?: GamSkillMeta['phVariant'],
];

const SILVER_BONUS_ROWS: readonly SilverBonusTuple[] = [
  // CL (FX)
  ['fx-gb1-staccata', 'FX', 'GB1', 'Staccata sagittale dx/sx 2" o frontale 2"', 'A', ['LA', 'LB', 'LC']],
  ['fx-gb1-flex-gd', 'FX', 'GB1', 'Massima flessione busto avanti g.d. 2"', '0.0', ['LA']],
  ['fx-gb1-flex-gu', 'FX', 'GB1', 'Massima flessione busto avanti g.u. 2"', '0.0', ['LA']],
  ['fx-gb1-squadra', 'FX', 'GB1', 'Squadra unita 2" o divaricata 2"', '0.0', ['LA', 'LB']],
  ['fx-gb1-ponte', 'FX', 'GB1', 'Ponte 2"', '0.0', ['LA', 'LB']],
  ['fx-gb1-vert-slancio', 'FX', 'GB1', 'Verticale di slancio 2"', 'A', ['LC']],
  ['fx-gb1-vert-impost', 'FX', 'GB1', 'Da posizione eretta verticale d’impostazione 2"', 'A', ['LC']],
  ['fx-gb1-mulinello', 'FX', 'GB1', 'Mulinello con gambe unite o divaricate', 'A', ['LC']],
  ['fx-gb2-vert-capov-gu', 'FX', 'GB2', 'Verticale di passaggio + capovolta avanti eretta g.u.', '0.0', ['LA', 'LB']],
  ['fx-gb2-vert-slancio', 'FX', 'GB2', 'Verticale di slancio 2"', 'A', ['LA', 'LB']],
  ['fx-gb2-rib2-flic', 'FX', 'GB2', 'Ribaltata a 2 o Flic Avanti', 'A', ['LB', 'LC']],
  ['fx-gb2-kip-testa', 'FX', 'GB2', 'Kip di testa (no uscita)', '0.1', ['LB', 'LC']],
  ['fx-gb2-salto-av-racc', 'FX', 'GB2', 'Salto avanti raccolto', 'A', ['LC']],
  ['fx-gb2-salto-av-teso', 'FX', 'GB2', 'Salto avanti teso', 'B', ['LC']],
  ['fx-gb3-capov-ind-proteso', 'FX', 'GB3', 'Capovolta indietro braccia tese arrivo proteso dietro (no uscita)', '0.0', ['LA']],
  ['fx-gb3-capov-ind-vert', 'FX', 'GB3', 'Capovolta indietro alla verticale braccia tese (no uscita)', '0.1', ['LB']],
  ['fx-gb3-rondata', 'FX', 'GB3', 'Rondata', '0.0', ['LB']],
  ['fx-gb3-flic-ind', 'FX', 'GB3', 'Flic indietro', 'A', ['LC']],
  ['fx-gb3-salto-d-racc', 'FX', 'GB3', 'Salto dietro raccolto', 'A', ['LC']],
  ['fx-gb3-salto-d-teso', 'FX', 'GB3', 'Salto dietro teso', 'B', ['LC']],
  ['fx-gb4-ruota', 'FX', 'GB4', 'Ruota (no uscita)', '0.0', ['LA']],
  ['fx-gb4-ruota-ruota', 'FX', 'GB4', 'Ruota + Ruota (no uscita)', '0.0', ['LB']],
  ['fx-gb4-rib1-ruota', 'FX', 'GB4', 'Ribaltata a 1 + Ruota (no uscita)', '0.1+0.0', ['LB', 'LC']],
  ['fx-gb4-rib1-rib2', 'FX', 'GB4', 'Ribaltata a 1 + Ribaltata a 2', '0.1+A', ['LB', 'LC']],

  // Fungo (PH)
  ['ph-gb1-2mul', 'PH', 'GB1', 'N. 2 Mulinelli consecutivi', 'A', ['LB'], 'FUNGHETTO'],
  ['ph-gb1-half-pivot', 'PH', 'GB1', '1/2 pivot (n° indef. mulinelli)', '0.1', ['LC'], 'FUNGHETTO'],
  ['ph-gb1-full-pivot', 'PH', 'GB1', '1 pivot (n° indef. mulinelli)', '0.2', ['LC'], 'FUNGHETTO'],
  ['ph-gb2-3mul', 'PH', 'GB2', 'N. 3 Mulinelli consecutivi', 'A', ['LB', 'LC'], 'FUNGHETTO'],
  ['ph-gb2-russo-180', 'PH', 'GB2', 'Russo 180°', 'A', ['LB', 'LC'], 'FUNGHETTO'],
  ['ph-gb2-russo-360', 'PH', 'GB2', 'Russo 360°', 'B', ['LC'], 'FUNGHETTO'],
  ['ph-gb3-half-pivot', 'PH', 'GB3', '1/2 pivot (n° indef. mulinelli)', '0.1', ['LB'], 'FUNGHETTO'],
  ['ph-gb3-tedesco', 'PH', 'GB3', 'Tedesco (Pelle)', '0.1', ['LB', 'LC'], 'FUNGHETTO'],
  ['ph-gb3-stockli-da', 'PH', 'GB3', 'Stockli d A', '0.1', ['LB', 'LC'], 'FUNGHETTO'],
  ['ph-gb4-usc-spinta', 'PH', 'GB4', 'Mulinello e spingere dietro per saltare a terra', '0.0', ['LB', 'LC'], 'FUNGHETTO'],
  ['ph-gb4-usc-tedesco', 'PH', 'GB4', 'Mulinello 1/4 giro + scavalcare 3/4 rot. (Tedesco)', '0.1', ['LC'], 'FUNGHETTO'],
  ['ph-gb4-russo-tedesco', 'PH', 'GB4', 'Russo 180° + Tedesco (Uscita)', 'A', ['LC'], 'FUNGHETTO'],

  // PP (PB)
  ['pb-gb1-oscill-brach', 'PB', 'GB1', 'Oscillazione completa brachiale av/d o d/av', '0.0', ['LB']],
  ['pb-gb1-kip-brach-gd', 'PB', 'GB1', 'Kip brachiale con arrivo a g.d.', '0.0', ['LB', 'LC']],
  ['pb-gb1-colpo-petto', 'PB', 'GB1', 'Colpo di petto', 'A', ['LC']],
  ['pb-gb2-oscill-app-orizz', 'PB', 'GB2', 'Oscillazione completa in appoggio all’orizzontale', '0.0', ['LB']],
  ['pb-gb2-oscill-vert', 'PB', 'GB2', 'Oscillazione alla verticale (anche 2")', 'A', ['LB', 'LC']],
  ['pb-gb2-vert-impost', 'PB', 'GB2', 'Verticale d’impostazione (da squadra g.u. o g.d.)', 'B', ['LC']],
  ['pb-gb3-kip-breve-gd', 'PB', 'GB3', 'Kip breve a g.d.', '0.0', ['LB']],
  ['pb-gb3-kip-lunga-gd', 'PB', 'GB3', 'Kip lunga a g.d.', '0.0', ['LB']],
  ['pb-gb3-tempo-kippe-brach', 'PB', 'GB3', 'Tempo kippe breve -> sosp. semirovesciata -> ... -> sosp. brachiale', '0.0', ['LB']],
  ['pb-gb3-kip-breve-sq', 'PB', 'GB3', 'Kip breve + squadra g.u. 2"', '0.1+A', ['LB', 'LC']],
  ['pb-gb3-kip-lunga-sq', 'PB', 'GB3', 'Kip lunga + squadra g.u. 2"', 'A+A', ['LB', 'LC']],
  ['pb-gb3-kip-breve-orizz', 'PB', 'GB3', 'Kip breve + 1/2 oscill. dietro all’orizzontale', '0.1', ['LC']],
  ['pb-gb3-kip-lunga-orizz', 'PB', 'GB3', 'Kip lunga + 1/2 oscill. dietro all’orizzontale', 'A', ['LC']],
  ['pb-gb3-impennata', 'PB', 'GB3', 'Impennata', 'A', ['LC']],
  ['pb-gb4-usc-orizz-spost', 'PB', 'GB4', 'Oscill. dietro all’orizzontale spostamento laterale', '0.0', ['LB']],
  ['pb-gb4-usc-vert-spost', 'PB', 'GB4', 'Oscill. dietro alla verticale spostamento laterale', '0.0', ['LB', 'LC']],
  ['pb-gb4-usc-av-half', 'PB', 'GB4', 'Oscill. avanti uscire 1/2 giro esterno', '0.0', ['LC']],
  ['pb-gb4-salto-d-racc-carp', 'PB', 'GB4', 'Salto dietro raccolto o carpiato', '0.1/A', ['LC']],
  ['pb-gb4-salto-av-racc', 'PB', 'GB4', 'Salto avanti raccolto', '0.1', ['LC']],
  ['pb-gb4-salto-d-teso', 'PB', 'GB4', 'Salto dietro teso', 'A', ['LC']],

  // Sbarra Bassa (HB)
  ['hb-gb1-infilata-popl', 'HB', 'GB1', 'Infilata 1 gamba presa poplitea + salita in appoggio', '0.0', ['LB']],
  ['hb-gb1-capov-ind-terra', 'HB', 'GB1', 'Da terra capovolta indietro in appoggio (senza spinta piedi)', '0.0', ['LB']],
  ['hb-gb1-infilata-1g-app', 'HB', 'GB1', 'Infilata 1 gamba per arrivare in appoggio', '0.0', ['LB', 'LC']],
  ['hb-gb2-giro-av-div-sag', 'HB', 'GB2', 'Giro avanti gambe divaricate sag.', '0.0', ['LB']],
  ['hb-gb2-giro-addom-ind', 'HB', 'GB2', 'Giro addominale indietro', '0.0', ['LB']],
  ['hb-gb2-fucs', 'HB', 'GB2', 'Fucs', '0.0', ['LB', 'LC']],
  ['hb-gb2-capov-orizz', 'HB', 'GB2', 'Capovolta all’orizzontale', '0.0', ['LC']],
  ['hb-gb3-kip-breve', 'HB', 'GB3', 'Kip breve', '0.1', ['LC']],
  ['hb-gb3-kip-lunga', 'HB', 'GB3', 'Kip lunga', '0.1', ['LC']],
  ['hb-gb3-giro-d-div-sag', 'HB', 'GB3', 'Giro dietro gambe divaricate sag.', '0.0', ['LB', 'LC']],
  ['hb-gb4-slancio-ind-salto', 'HB', 'GB4', 'Dall’appoggio slancio indietro all’orizzontale e salto a terra', '0.0', ['LB']],
  ['hb-gb4-fioretto', 'HB', 'GB4', 'Fioretto g.d./g.u. anche con 1/2 giro', '0.1', ['LB', 'LC']],
  ['hb-gb4-infilata-gu-salto', 'HB', 'GB4', 'Infilata g.u. e salto a terra', '0.1', ['LC']],
];

export const GAM_SILVER_BONUSES: readonly GamBonusDefinition[] = SILVER_BONUS_ROWS.map(
  ([id, apparatus, group, labelIt, valueNote, allowedLevels, phVariant]): GamBonusDefinition => ({
    id: `gam-silver:bonus:${id}`,
    program: 'SILVER_FREE',
    apparatus,
    group,
    labelIt,
    valueNote,
    allowedLevels: [...allowedLevels],
    ...(phVariant ? { phVariant } : {}),
  }),
);

export function getGamSilverSkillById(id: string): Skill | undefined {
  return SILVER_SKILL_BY_ID.get(id);
}

export function getGamSilverMtBonusKey(level: GamSilverLevel, ageGroup?: GamSilverAgeGroup): string {
  if (level === 'LA') return 'LA';
  if (level === 'ECCELLENZA') return 'ECCELLENZA';
  const isA1A2 = ageGroup === 'A1' || ageGroup === 'A2';
  return `${level}_${isA1A2 ? 'A1_A2' : 'A3_J_S'}`;
}

export function getGamSilverSkillsForApparatus(
  apparatus: Apparatus,
  level: GamSilverLevel,
  opts?: { ageGroup?: GamSilverAgeGroup; phNoPommels?: boolean },
): Skill[] {
  if (!GAM_SILVER_APPARATUS_BY_LEVEL[level].includes(apparatus)) {
    return [];
  }

  return GAM_SILVER_2026_SKILLS.filter((s) => {
    const meta = s.gamMeta;
    if (!meta || s.apparatus !== apparatus) return false;
    if (!meta.allowedLevels?.includes(level)) return false;

    if (level === 'ECCELLENZA') {
      if (meta.program !== 'SILVER_ECCELLENZA') return false;
      if (apparatus === 'PH') {
        const canUseCsm = !opts?.ageGroup || opts.ageGroup === 'A3';
        const wantVariant: GamSkillMeta['phVariant'] = opts?.phNoPommels && canUseCsm ? 'CSM' : 'CCM';
        if (meta.phVariant !== wantVariant) return false;
      }
      return true;
    }

    return meta.program === 'SILVER_FREE';
  });
}

export function getGamSilverBonusesForApparatus(
  apparatus: Apparatus,
  level: GamSilverLevel,
): GamBonusDefinition[] {
  if (level === 'ECCELLENZA' || !GAM_SILVER_APPARATUS_BY_LEVEL[level].includes(apparatus)) {
    return [];
  }
  if (apparatus === 'VT' || apparatus === 'MT' || apparatus === 'SR') {
    return [];
  }
  return GAM_SILVER_BONUSES.filter(
    (b) => b.apparatus === apparatus && b.allowedLevels.includes(level),
  );
}

export function isCopSkillAllowedForGamSilver(
  skill: Pick<Skill, 'apparatus' | 'difficultyLetter' | 'difficultyValue'>,
  level: GamSilverLevel,
): boolean {
  if (level === 'LA') return false;

  if (level === 'LB' || level === 'LC') {
    if (skill.apparatus === 'PH' || skill.apparatus === 'VT' || skill.apparatus === 'MT' || skill.apparatus === 'SR') {
      return false;
    }
    const maxLetter: DifficultyLetter = level === 'LB' ? 'A' : 'B';
    if (skill.difficultyLetter) {
      return LETTER_ORDER[skill.difficultyLetter] <= LETTER_ORDER[maxLetter];
    }
    if (skill.difficultyValue !== undefined) {
      return skill.difficultyValue <= LETTER_VALUES[maxLetter] + 1e-9;
    }
    return true;
  }

  // ECCELLENZA: max C on non-VT, VT <= 3.2
  if (skill.apparatus === 'VT') {
    if (skill.difficultyValue !== undefined) {
      return skill.difficultyValue <= 3.2 + 1e-9;
    }
    return true;
  }
  if (skill.apparatus === 'MT') return false;

  if (skill.difficultyLetter) {
    return LETTER_ORDER[skill.difficultyLetter] <= LETTER_ORDER.C;
  }
  if (skill.difficultyValue !== undefined) {
    return skill.difficultyValue <= LETTER_VALUES.C + 1e-9;
  }
  return true;
}
