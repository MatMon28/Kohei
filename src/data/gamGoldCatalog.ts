import type {
  Apparatus,
  DifficultyLetter,
  GamBonusDefinition,
  GamGoldLevel,
  GamSkillMeta,
  Skill,
} from '../types';
import { registerFgiCatalogSkills } from './fgiCatalogLoader';

export const GAM_GOLD_LEVELS: readonly GamGoldLevel[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];

export const GAM_GOLD_MAX_DIFFICULTY: Record<Exclude<GamGoldLevel, 'A1'>, DifficultyLetter> = {
  A2: 'B',
  A3: 'C',
  A4: 'D',
  A5: 'E',
  A6: 'F',
};

const LETTER_ORDER: Record<DifficultyLetter, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9, J: 10,
};

const LETTER_VALUES: Record<DifficultyLetter, number> = {
  A: 0.1, B: 0.2, C: 0.3, D: 0.4, E: 0.5, F: 0.6, G: 0.7, H: 0.8, I: 0.9, J: 1.0,
};

type GamApp = GamSkillMeta['apparatus'];

type A1Tuple = readonly [
  apparatus: GamApp,
  row: number,
  text: string,
  expandedIt: string,
  opts?: {
    dv?: number;
    kind?: GamSkillMeta['kind'];
    isDismount?: boolean;
    hasLanding?: boolean;
    phVariant?: GamSkillMeta['phVariant'];
    bonusGroup?: string;
  },
];

const A1_ROWS: readonly A1Tuple[] = [
  // CL (FX) - 10 rows x 0.50
  ['FX', 1, 'Rincorsa, tuffo + pennello 1/1 avv.', 'Piccola rincorsa, battuta a piedi pari, tuffo + salto pennello con 1/1 avvitamento AL', { hasLanding: true }],
  ['FX', 2, 'Ruota arrivo laterale + 1/4 giro avanti', 'Braccia in alto, ruota con arrivo laterale braccia in alto + 1/4 giro avanti a piedi pari braccia fuori'],
  ['FX', 3, 'Equilibrio su 1 gamba 2"', 'Slancio gamba sx/dx e passo per orizzontale in equilibrio su 1 gamba 2" (braccia libere)'],
  ['FX', 4, 'Verticale mantenuta 2"', 'Riunire gambe in stazione eretta, verticale mantenuta 2"'],
  ['FX', 5, 'Verticale capovolta a staccata -> frontale', 'Dalla verticale capovolta avanti diretta a staccata sx/dx, ruotando sx/dx staccata frontale (braccia libere)'],
  ['FX', 6, 'Staccata frontale -> 1/2 giro AL supino', 'Dalla staccata frontale busto avanti a terra, unire gambe dietro, 1/2 giro AL in decubito supino'],
  ['FX', 7, 'Ponte mantenuto 2"', 'Ponte mantenuto 2", riscendere in decubito supino'],
  ['FX', 8, 'Candela -> squadra g.u. 2"', 'Rotolamento dietro a candela (braccia in alto poggiate a terra), rotolare avanti a squadra g.u. 2"'],
  ['FX', 9, 'Max chiusura seduta -> capovolta ind. braccia ritte', 'Posizione seduta braccia in alto, flessione lenta busto avanti (max chiusura), ritorno lento seduto, senza slancio avanti capovolta indietro a braccia ritte e gambe tese fino a stazione eretta'],
  ['FX', 10, 'Presalto rondata + pennello', 'Dal presalto rondata seguita da pennello', { hasLanding: true }],

  // Funghetto (PH) - 10 rows x 0.50
  ['PH', 1, 'Partenza piedi uniti + 1° mulinello', 'Stazione eretta piedi uniti, spinta dei piedi ed eseguire un mulinello', { phVariant: 'FUNGHETTO' }],
  ...[2, 3, 4, 5, 6, 7, 8, 9].map((r): A1Tuple => ['PH', r, `Mulinello (${r}°)`, `Mulinello (riga ${r})`, { phVariant: 'FUNGHETTO' }]),
  ['PH', 10, 'Mulinello + spinta dietro a terra', 'Mulinello e, al termine, spingere dietro per saltare a terra a piedi uniti', { phVariant: 'FUNGHETTO', isDismount: true, hasLanding: true }],

  // Anelli (SR) - 10 rows x 0.50
  ['SR', 1, 'Salita squadrata a squadra rovesciata 2"', 'Dalla sospensione salire a corpo squadrato e braccia tese alla squadra rovesciata 2"'],
  ['SR', 2, 'Distendere alla verticale in sosp. 2"', 'Distendere il corpo alla verticale in sospensione 2"'],
  ['SR', 3, 'Discesa lenta a sosp. dorsale tesa 2"', 'Flettendo AAII (max chiusura), scendere lentamente dietro alla sospensione dorsale tesa 2"'],
  ['SR', 4, 'Risalita lenta a verticale in sosp.', 'Risalire lentamente alla verticale in sospensione passando per max chiusura'],
  ['SR', 5, 'Presa di slancio + 1 oscillazione d/av', 'Presa di slancio, spingere avanti + 1 oscillazione completa dietro-avanti'],
  ...[6, 7, 8, 9].map((r): A1Tuple => ['SR', r, `Oscillazione dietro-avanti (${r - 4}°)`, `Oscillazione dietro-avanti (riga ${r})`]),
  ['SR', 10, 'Mezza oscill. dietro + abbandono a terra', 'Mezza oscillazione dietro e abbandono impugnature per saltare a terra', { isDismount: true, hasLanding: true }],

  // Volteggio (VT) - Jump 1 (15.00) + optional Bonus Jump 2 (+0.50)
  ['VT', 1, 'Flic avanti con azione di courbette avanti', 'Salto n° 1 obbligatorio: Flic avanti con azione di courbette avanti (P.P. 15,00)', { dv: 15.0, kind: 'COMPULSORY_ROW', hasLanding: true }],
  ['VT', 2, 'Salto teso avanti superando il cubone (Bonus)', 'Salto n° 2 opzionale BONUS (+0,50): Salto teso avanti superando il cubone (solo se salto 1 != 0,0)', { dv: 0.5, kind: 'BONUS', hasLanding: true, bonusGroup: 'A1_VT_BONUS' }],

  // Parallele Pari (PB) - 10 rows x 0.50
  ['PB', 1, 'Kippe breve -> semirovesciata + 1 oscill. av/d', "Dall'appoggio, tempo di kippe breve, rovesciamento in sosp. semirovesciata + 1 oscillazione completa avanti-dietro"],
  ['PB', 2, '2ª oscillazione av/d in semirovesciata', 'Seconda oscillazione completa avanti-dietro in sosp. semirovesciata'],
  ['PB', 3, 'Distendere av. in sosp. lunga + 1 oscill. d/av', 'Mezza oscillazione avanti in sosp. semirovesciata, distendere avanti in sospensione lunga a gambe flesse + 1 oscillazione completa dietro-avanti'],
  ['PB', 4, 'Sosp. brachiale + 1 oscillazione av/d', 'Mezza oscillazione dietro in sospensione, flettere le braccia in sosp. brachiale + 1 oscillazione completa avanti-dietro'],
  ['PB', 5, 'Kippe in appoggio a gambe divaricate', 'Mezza oscillazione avanti + azione di kippe in appoggio a gambe divaricate'],
  ['PB', 6, 'Squadra a gambe divaricate 2"', 'Squadra a gambe divaricate 2"'],
  ['PB', 7, 'Riunire dietro passando per orizzontale', 'Dalla squadra divaricata riunire dietro passando per l’orizzontale'],
  ['PB', 8, '1ª oscillazione completa in appoggio av/d', 'Oscillazione completa in appoggio avanti-dietro'],
  ['PB', 9, '2ª oscillazione completa in appoggio av/d', 'Seconda oscillazione completa in appoggio avanti-dietro'],
  ['PB', 10, '3ª oscillazione + spostamento laterale a terra', 'Terza oscillazione e nella fase dietro con spostamento laterale saltare a terra', { isDismount: true, hasLanding: true }],

  // Sbarra (HB) - 10 rows x 0.50
  ['HB', 1, 'Trazione braccia, capovolta lenta in appoggio', 'Dalla sospensione con trazione braccia, capovolta lenta in appoggio a gambe tese'],
  ['HB', 2, 'Slancio dietro all’orizzontale', 'Con continuità slancio dietro all’orizzontale'],
  ['HB', 3, 'Giro addominale', 'Giro addominale'],
  ['HB', 4, '1/2 giro addominale -> atteggiamento lungo', 'Continuando la rotazione dietro, 1/2 giro addominale e allineando avanti AASS portarsi in atteggiamento lungo'],
  ...[5, 6, 7, 8, 9].map((r): A1Tuple => ['HB', r, `Oscillazione dietro-avanti (${r - 4}°)`, `Oscillazione dietro-avanti (riga ${r})`]),
  ['HB', 10, 'Mezza oscill. dietro + abbandono a terra', 'Mezza oscillazione dietro e abbandono impugnature per saltare a terra', { isDismount: true, hasLanding: true }],
];

type PrepTuple = readonly [
  idSuffix: string,
  apparatus: Exclude<GamApp, 'VT' | 'MT'>,
  eg: 1 | 2 | 3 | 4,
  dv: number,
  text: string,
  expandedIt: string,
  opts?: {
    noDismount?: boolean;
    isDismount?: boolean;
    hasLanding?: boolean;
    phVariant?: GamSkillMeta['phVariant'];
    allowedLevels?: readonly string[];
    countsAsElements?: number;
  },
];

const PREP_ITEMS: readonly PrepTuple[] = [
  // FX A2-A5
  ['fx-g1-flex-gu', 'FX', 1, 0.0, 'Max flessione busto avanti g.u. 2"', 'Massima flessione busto avanti a gambe unite 2"'],
  ['fx-g1-flex-gd', 'FX', 1, 0.0, 'Max flessione busto avanti g.d. 2"', 'Massima flessione busto avanti a gambe divaricate 2"'],
  ['fx-g1-sforbiciata', 'FX', 1, 0.0, 'Sforbiciata', 'Sforbiciata'],
  ['fx-g1-pennello-360', 'FX', 1, 0.0, 'Salto pennello 360° AL', 'Salto pennello con 360° giro sull’asse longitudinale', { hasLanding: true }],
  ['fx-g2-kippe-testa', 'FX', 2, 0.1, 'Kippe di testa', 'Kippe di testa (no uscita)', { noDismount: true }],
  ['fx-g2-ribaltata-1g', 'FX', 2, 0.1, 'Ribaltata a 1 gamba', 'Ribaltata a 1 gamba (no uscita)', { noDismount: true }],
  ['fx-g3-ruota', 'FX', 3, 0.0, 'Ruota', 'Ruota (no uscita)', { noDismount: true }],
  ['fx-g3-rondata', 'FX', 3, 0.0, 'Rondata', 'Rondata'],
  ['fx-g3-capov-ind-vert', 'FX', 3, 0.1, 'Capovolta indietro alla verticale braccia tese', 'Capovolta indietro alla verticale a braccia tese (no uscita)', { noDismount: true }],
  ['fx-g3-salto-tempo', 'FX', 3, 0.2, 'Salto tempo', 'Salto tempo', { hasLanding: true }],
  ['fx-g3-salto-dietro-teso', 'FX', 3, 0.2, 'Salto dietro teso', 'Salto dietro teso', { hasLanding: true }],

  // PH A2-A5 (CSM & [CCM A5])
  ['ph-g1-preforbice', 'PH', 1, 0.0, 'Pre-Forbice frontale o dorsale [CCM A5]', 'Pre-Forbice frontale o dorsale (solo CCM A5)', { phVariant: 'CCM', allowedLevels: ['A5'] }],
  ['ph-g2-2mul-long', 'PH', 2, 0.0, '2° mulinello longitudinale', 'Secondo mulinello longitudinale', { phVariant: 'CSM' }],
  ['ph-g2-2mul-tf', 'PH', 2, 0.0, '2° mulinello trasv. frontale', 'Secondo mulinello trasversale frontale', { phVariant: 'CSM' }],
  ['ph-g2-2mul-td', 'PH', 2, 0.0, '2° mulinello trasv. dorsale', 'Secondo mulinello trasversale dorsale', { phVariant: 'CSM' }],
  ['ph-g2-2mul-th-long', 'PH', 2, 0.0, '2° mulinello Thomas long.', 'Secondo mulinello Thomas longitudinale', { phVariant: 'CSM' }],
  ['ph-g2-2mul-th-trasv', 'PH', 2, 0.0, '2° mulinello Thomas trasv.', 'Secondo mulinello Thomas trasversale', { phVariant: 'CSM' }],
  ['ph-g2-3mul-long', 'PH', 2, 0.0, '3° mulinello longitudinale', 'Terzo mulinello longitudinale', { phVariant: 'CSM' }],
  ['ph-g2-3mul-tf', 'PH', 2, 0.0, '3° mulinello trasv. frontale', 'Terzo mulinello trasversale frontale', { phVariant: 'CSM' }],
  ['ph-g2-3mul-td', 'PH', 2, 0.0, '3° mulinello trasv. dorsale', 'Terzo mulinello trasversale dorsale', { phVariant: 'CSM' }],
  ['ph-g2-3mul-th-long', 'PH', 2, 0.0, '3° mulinello Thomas long.', 'Terzo mulinello Thomas longitudinale', { phVariant: 'CSM' }],
  ['ph-g2-3mul-th-trasv', 'PH', 2, 0.0, '3° mulinello Thomas trasv.', 'Terzo mulinello Thomas trasversale', { phVariant: 'CSM' }],
  ['ph-g2-mul-14-in', 'PH', 2, 0.0, 'Mulinello con 1/4 rot. entrata', 'Mulinello con 1/4 di rotazione in entrata', { phVariant: 'CSM' }],
  ['ph-g2-mul-14-out', 'PH', 2, 0.0, 'Mulinello con 1/4 rot. uscita', 'Mulinello con 1/4 di rotazione in uscita', { phVariant: 'CSM' }],
  ['ph-g2-half-pivot', 'PH', 2, 0.1, '1/2 Pivot (n° indef. mulinelli)', '1/2 Pivot (numero indefinito di mulinelli)', { phVariant: 'CSM' }],
  ['ph-g2-full-pivot', 'PH', 2, 0.2, '1 Pivot (n° indef. mulinelli)', '1 Pivot (numero indefinito di mulinelli)', { phVariant: 'CSM' }],
  ['ph-g2-mul-centro', 'PH', 2, 0.2, 'Mulinello trasv. al centro tra i nastri', 'Mulinello trasversale al centro tra i nastri', { phVariant: 'CSM' }],
  ['ph-g3-trasp-33-av', 'PH', 3, 0.3, 'Trasporto trasversale 3/3 AVANTI', 'Trasporto trasversale 3/3 avanti', { phVariant: 'CSM' }],
  ['ph-g3-trasp-33-di', 'PH', 3, 0.3, 'Trasporto trasversale 3/3 DIETRO', 'Trasporto trasversale 3/3 dietro', { phVariant: 'CSM' }],
  ['ph-g4-usc-long-14', 'PH', 4, 0.0, 'Da mul. long. superare cavallo 1/4 giro a terra', 'Dal mulinello longitudinale superare il cavallo con 1/4 giro e saltare a terra', { phVariant: 'CSM', isDismount: true, hasLanding: true }],
  ['ph-g4-usc-td', 'PH', 4, 0.0, 'Mul. trasv. dors. superare cavallo a terra', 'Mulinello trasversale dorsale, superare il cavallo e spingere dietro a terra', { phVariant: 'CSM', isDismount: true, hasLanding: true }],
  ['ph-g4-usc-tf', 'PH', 4, 0.0, 'Mul. trasv. front. spingere dietro a terra', 'Mulinello trasversale frontale, spingere dietro a terra', { phVariant: 'CSM', isDismount: true, hasLanding: true }],
  ['ph-g4-perno-inv-ccm', 'PH', 4, 0.1, 'Perno/Stockli inverso + superare cavallo (Uscita) [CCM A5]', 'Perno/Stockli inverso + superare il cavallo (Uscita, solo CCM A5)', { phVariant: 'CCM', allowedLevels: ['A5'], isDismount: true, hasLanding: true }],

  // SR A2-A5
  ['sr-g1-oscill-1', 'SR', 1, 0.0, 'Oscillazione completa av/d o d/av all’orizz.', 'Oscillazione completa avanti-dietro o dietro-avanti all’orizzontale'],
  ['sr-g1-oscill-3', 'SR', 1, 0.0, '3 oscillazioni complete av/d o d/av (3 elem.)', '3 oscillazioni complete avanti-dietro o dietro-avanti (conteggio 3 elementi)', { countsAsElements: 3 }],
  ['sr-g1-squadra-capov-vert', 'SR', 1, 0.0, 'Da squadra capovolgersi alla vert. in sosp.', 'Dalla squadra in appoggio capovolgersi avanti alla verticale in sospensione'],
  ['sr-g1-salire-vert-sosp', 'SR', 1, 0.0, 'Salire squadrato/teso alla vert. in sosp.', 'Salire a corpo squadrato o teso alla verticale in sospensione (braccia tese)'],
  ['sr-g1-scendere-sosp-dors', 'SR', 1, 0.0, 'Da vert. in sosp. scendere a sosp. dorsale', 'Dalla verticale in sospensione scendere a corpo teso alla sospensione dorsale'],
  ['sr-g1-sosp-dors-salire-vert', 'SR', 1, 0.0, 'Da sosp. dorsale salire alla vert. in sosp.', 'Dalla sospensione dorsale salire a corpo squadrato alla verticale in sospensione'],
  ['sr-g1-honma-gf', 'SR', 1, 0.1, 'Honma a gambe flesse', 'Honma a gambe flesse'],
  ['sr-g2-entrata-carpea', 'SR', 2, 0.0, 'Entrata carpea', 'Entrata carpea (salire di forza a braccia flesse all’appoggio)'],
  ['sr-g2-orizz-dors-gd', 'SR', 2, 0.0, 'Orizzontale in sosp. dorsale g.d. 2"', 'Orizzontale in sospensione dorsale a gambe divaricate 2"'],
  ['sr-g2-discesa-lenta-vert', 'SR', 2, 0.0, 'Da vert. tesa scendere piegando braccia', 'Dalla verticale tesa scendere lentamente piegando le braccia alla verticale in sospensione'],
  ['sr-g4-abbandono-oscill', 'SR', 4, 0.0, 'Da oscill. dietro abbandono e salto a terra', 'Al termine oscillazione dietro abbandono impugnature e salto a terra', { isDismount: true, hasLanding: true }],
  ['sr-g4-doppio-racc-libero', 'SR', 4, 0.2, 'Doppio salto dietro raccolto libero', 'Doppio salto dietro raccolto libero', { isDismount: true, hasLanding: true }],

  // PB A2-A5
  ['pb-g1-kip-brach-gd', 'PB', 1, 0.0, 'Kip brachiale o Colpo di petto a g.d.', 'Kip brachiale o Colpo di petto a gambe divaricate'],
  ['pb-g1-oscill-brach-sopra', 'PB', 1, 0.0, 'Oscill. completa brachiale sopra staggi', 'Oscillazione completa brachiale sopra staggi avanti-dietro o dietro-avanti'],
  ['pb-g1-oscill-brach-45', 'PB', 1, 0.0, 'Oscill. completa brachiale a 45°', 'Oscillazione completa brachiale a 45° avanti-dietro o dietro-avanti'],
  ['pb-g1-kip-brach-gu', 'PB', 1, 0.1, 'Kip brachiale a g.u.', 'Kip brachiale a gambe unite'],
  ['pb-g1-slanciapp-d-orizz', 'PB', 1, 0.1, 'Slanciappoggio dietro all’orizzontale', 'Slanciappoggio dietro all’orizzontale'],
  ['pb-g2-oscill-app-orizz', 'PB', 2, 0.0, 'Oscill. completa in appoggio all’orizz.', 'Oscillazione completa in appoggio all’orizzontale'],
  ['pb-g2-squadra-vert-omeri', 'PB', 2, 0.0, 'Da squadra 2" salire in vert. omeri 2"', 'Dalla squadra 2" salire in verticale sugli omeri 2"'],
  ['pb-g2-cambio-esterno', 'PB', 2, 0.1, 'Cambio Esterno (anche da vert. 2")', 'Cambio Esterno (anche da verticale 2")'],
  ['pb-g2-cambio-interno', 'PB', 2, 0.1, 'Cambio Interno (anche da vert. 2")', 'Cambio Interno (anche da verticale 2")'],
  ['pb-g2-dietrofront-orizz', 'PB', 2, 0.1, 'Dietro-front all’orizzontale', 'Dietro-front all’orizzontale (non riconosciuto sotto orizzontale)'],
  ['pb-g2-half-diamidov', 'PB', 2, 0.2, '1/2 Diamidov e rientrare', '1/2 Diamidov e rientrare'],
  ['pb-g2-dietrofront-45', 'PB', 2, 0.2, 'Dietro-front a 45°', 'Dietro-front a 45°'],
  ['pb-g3-kip-breve-gd', 'PB', 3, 0.0, 'Kip breve a g.d.', 'Kip breve a gambe divaricate'],
  ['pb-g3-kip-lunga-gd', 'PB', 3, 0.0, 'Kip lunga a g.d.', 'Kip lunga a gambe divaricate'],
  ['pb-g3-oscill-sosp', 'PB', 3, 0.0, 'Oscillazione completa in sospensione', 'Oscillazione completa in sospensione'],
  ['pb-g3-seq-sosp-brach', 'PB', 3, 0.0, 'Tempo kippe breve -> semirovesc. -> sosp. brach.', 'Dall’appoggio tempo kippe breve -> sosp. semirovesciata -> sosp. lunga gambe flesse -> 1/2 oscill. dietro -> sosp. brachiale'],
  ['pb-g3-kip-breve', 'PB', 3, 0.1, 'Kip breve', 'Kip breve'],
  ['pb-g3-semirov-kip-gd', 'PB', 3, 0.1, 'Oscill. semirovesc. av/d + Kip breve g.d.', 'Oscillazione in sospensione semirovesciata av/d + Kip breve a gambe divaricate'],
  ['pb-g3-controkip-45', 'PB', 3, 0.2, 'Controkip a 45°', 'Controkip a 45°'],
  ['pb-g3-semirov-kip', 'PB', 3, 0.2, 'Oscill. semirovesc. av/d + Kip breve', 'Oscillazione in sospensione semirovesciata av/d + Kip breve'],
  ['pb-g4-usc-vert-spost', 'PB', 4, 0.0, 'Da oscill. dietro vert. spostamento laterale', 'Dall’oscillazione dietro alla verticale spostamento laterale', { isDismount: true, hasLanding: true }],
  ['pb-g4-usc-orizz-spost', 'PB', 4, 0.0, 'Da oscill. dietro orizz. spostamento laterale', 'Dall’oscillazione dietro all’orizzontale spostamento laterale', { isDismount: true, hasLanding: true }],
  ['pb-g4-usc-av-half-est', 'PB', 4, 0.0, 'Da oscill. avanti uscire 1/2 giro esterno', 'Dall’oscillazione avanti uscire con 1/2 giro esterno', { isDismount: true, hasLanding: true }],
  ['pb-g4-salto-av-racc', 'PB', 4, 0.1, 'Salto avanti raccolto', 'Salto avanti raccolto', { isDismount: true, hasLanding: true }],
  ['pb-g4-salto-d-racc', 'PB', 4, 0.1, 'Salto dietro raccolto', 'Salto dietro raccolto', { isDismount: true, hasLanding: true }],

  // HB A2-A5
  ['hb-g1-oscill-3', 'HB', 1, 0.0, '3 oscillazioni complete (av/d) all’orizz. (3 elem.)', '3 oscillazioni complete (av/d) all’orizzontale (conteggio 3 elementi anche oltre cap Gr. 1)', { countsAsElements: 3 }],
  ['hb-g1-slanciapp-presa', 'HB', 1, 0.0, 'Slanciappoggio / Presa di slancio', 'Slanciappoggio / Presa di slancio'],
  ['hb-g1-fucs', 'HB', 1, 0.0, 'Fucs', 'Fucs'],
  ['hb-g1-cf-succ-sbarra', 'HB', 1, 0.0, 'Cambio fronte av. cambio succ. alt. sbarra', 'Cambio di fronte avanti con cambio successivo impugnature all’altezza sbarra'],
  ['hb-g1-cf-mista', 'HB', 1, 0.0, 'Cambio fronte av. presa mista e cambio ritorno', 'Cambio di fronte avanti, slancio avanti presa mista e cambio nel ritorno'],
  ['hb-g1-cf-succ-45', 'HB', 1, 0.1, 'Cambio fronte av. cambio succ. 45°', 'Cambio di fronte avanti con cambio successivo impugnature a 45°'],
  ['hb-g1-perno-scarso', 'HB', 1, 0.1, 'Perno scarso', 'Perno scarso (da granvolta av. palmare 1/2 giro senza vert. ripresa palmare)'],
  ['hb-g1-granv-giro', 'HB', 1, 0.2, 'Granvolta con un giro (cambio a petto/perno)', 'Granvolta con un giro (cambio a petto/perno)'],
  ['hb-g2-sl-d-palm-dors-orizz', 'HB', 2, 0.0, 'Slancio ind. cambio sim. palm->dors orizz.', 'Slancio indietro con cambio simultaneo palmare->dorsale all’orizzontale'],
  ['hb-g2-sl-av-dors-palm-orizz', 'HB', 2, 0.0, 'Slancio av. cambio sim/succ dors->palm orizz.', 'Slancio avanti con cambio simultaneo/successivo dorsale->palmare all’orizzontale'],
  ['hb-g2-cf-sim-orizz', 'HB', 2, 0.0, 'Cambio fronte av. cambio sim. all’orizz.', 'Cambio di fronte avanti con cambio simultaneo impugnature all’orizzontale'],
  ['hb-g2-sl-d-palm-dors-45', 'HB', 2, 0.1, 'Slancio dietro cambio palm->dors a 45°', 'Slancio dietro cambio palmare->dorsale a 45°'],
  ['hb-g2-sl-av-dors-palm-45', 'HB', 2, 0.1, 'Slancio avanti cambio dors->palm a 45°', 'Slancio avanti cambio dorsale->palmare a 45°'],
  ['hb-g2-cf-sim-45', 'HB', 2, 0.1, 'Cambio fronte av. cambio sim. a 45°', 'Cambio di fronte avanti con cambio simultaneo a 45°'],
  ['hb-g3-capov-ind-sosp', 'HB', 3, 0.0, 'Capovolta indietro in appoggio da sosp. ferma', 'Capovolta indietro in appoggio da sospensione ferma'],
  ['hb-g3-capov-av-lenta', 'HB', 3, 0.0, 'Capovolta avanti lenta in sosp.', 'Capovolta avanti lenta in sospensione'],
  ['hb-g3-capov-palm-vert', 'HB', 3, 0.0, 'Capovolta app. palmare + slancio alla vert.', 'Capovolta in appoggio palmare + slancio diretto alla verticale'],
  ['hb-g3-giro-addom', 'HB', 3, 0.0, 'Giro addominale', 'Giro addominale'],
  ['hb-g3-capov-d-orizz', 'HB', 3, 0.0, 'Capovolta dietro all’orizzontale', 'Capovolta dietro all’orizzontale'],
  ['hb-g3-infilata-1g', 'HB', 3, 0.0, 'Infilata a 1 gamba', 'Infilata a 1 gamba'],
  ['hb-g3-cf-sottouscita', 'HB', 3, 0.0, 'Cambio di fronte in app. con sottouscita gamba', 'Cambio di fronte in appoggio con sottouscita gamba'],
  ['hb-g3-ochetta', 'HB', 3, 0.0, 'Giro addominale avanti (ochetta)', 'Giro addominale avanti (ochetta)'],
  ['hb-g3-giro-pianta-gu', 'HB', 3, 0.0, 'Giro di pianta indietro g.u.', 'Giro di pianta indietro a gambe unite'],
  ['hb-g3-giri-div-sag', 'HB', 3, 0.0, 'Giro av/ind gambe divaricate sag.', 'Giro avanti/indietro gambe divaricate sagittalmente'],
  ['hb-g3-kip-lunga', 'HB', 3, 0.1, 'Kip lunga', 'Kip lunga'],
  ['hb-g3-kip-breve', 'HB', 3, 0.1, 'Kip breve (front./dors.)', 'Kip breve (frontale/dorsale)'],
  ['hb-g3-kip-dorsale', 'HB', 3, 0.1, 'Kip dorsale', 'Kip dorsale'],
  ['hb-g3-infilata-gu', 'HB', 3, 0.1, 'Infilata a g.u.', 'Infilata a gambe unite'],
  ['hb-g3-giro-stalder', 'HB', 3, 0.1, 'Giro stalder', 'Giro stalder'],
  ['hb-g4-fioretto', 'HB', 4, 0.0, 'Fioretto g.d. o g.u. (anche 1/2 giro)', 'Dall’appoggio fioretto g.d. o g.u. anche con 1/2 giro', { isDismount: true, hasLanding: true }],
  ['hb-g4-oscill-saltare', 'HB', 4, 0.0, 'Da oscill. ind. all’orizz. saltare a terra', 'Al termine oscillazione indietro all’orizzontale saltare a terra', { isDismount: true, hasLanding: true }],
  ['hb-g4-salto-d-ragg-carp', 'HB', 4, 0.1, 'Salto dietro raggruppato o carpiato', 'Salto dietro raggruppato o carpiato', { isDismount: true, hasLanding: true }],
];

type VaultTuple = readonly [
  idSuffix: string,
  group: 'A' | 'B' | 'C' | 'D',
  text: string,
  dv: number,
  allowedLevels: readonly GamGoldLevel[],
  bonusHighlightedLevels?: readonly GamGoldLevel[],
];

const VAULT_GROUP_NUM: Record<'A' | 'B' | 'C' | 'D', 1 | 2 | 3 | 4> = {
  A: 1, B: 2, C: 3, D: 4,
};

const GOLD_VAULTS: readonly VaultTuple[] = [
  ['vt-a-ribaltata', 'A', 'Ribaltata', 1.2, ['A2', 'A3', 'A4', 'A5', 'A6'], ['A2']],
  ['vt-a-rib-av-racc', 'A', 'Ribaltata salto avanti Raccolto', 2.0, ['A2', 'A3', 'A4', 'A5', 'A6'], ['A3', 'A4']],
  ['vt-a-rib-av-racc-half', 'A', 'Ribaltata salto avanti Raccolto 1/2 avv.', 2.4, ['A4', 'A5', 'A6'], ['A4']],
  ['vt-a-rib-av-carp', 'A', 'Ribaltata salto avanti Carpiato', 2.4, ['A4', 'A5', 'A6']],
  ['vt-a-rib-av-carp-half', 'A', 'Ribaltata salto avanti Carpiato 1/2 avv.', 2.8, ['A5', 'A6']],
  ['vt-b-tsuk-racc', 'B', 'Tsukahara raccolto', 1.8, ['A2', 'A3', 'A4', 'A5', 'A6']],
  ['vt-b-tsuk-carp', 'B', 'Tsukahara carpiato', 2.0, ['A3', 'A4', 'A5', 'A6']],
  ['vt-b-tsuk-teso', 'B', 'Tsukahara teso', 2.8, ['A4', 'A5', 'A6']],
  ['vt-b-ruota-av-racc', 'B', 'Ruota 1/4 giro e salto avanti Raccolto', 2.0, ['A2', 'A3', 'A4', 'A5', 'A6'], ['A3', 'A4']],
  ['vt-b-ruota-av-carp', 'B', 'Ruota 1/4 giro e salto avanti Carpiato', 2.4, ['A4', 'A5', 'A6'], ['A4']],
  ['vt-b-kasamatsu-racc', 'B', 'Ruota 1/4 giro e salto av. Raccolto 1/2 avv. (Kasamatsu)', 2.4, ['A3', 'A4', 'A5', 'A6']],
  ['vt-b-ruota-av-teso', 'B', 'Ruota 1/4 giro e salto avanti Teso', 3.2, ['A5', 'A6']],
  ['vt-b-kasamatsu-teso', 'B', 'Kasamatsu teso', 3.6, ['A5', 'A6']],
  ['vt-c-rond-half-rib-racc-half', 'C', 'Rondata 1/2 giro e ribaltata + salto av. Raccolto 1/2 avv.', 2.6, ['A5', 'A6']],
  ['vt-c-yurchenko-teso-11', 'C', 'Yurchenko teso 1/1 avv.', 3.6, ['A5', 'A6']],
  ['vt-d-rond-flic', 'D', 'Rondata Flic', 1.2, ['A2', 'A3', 'A4', 'A5', 'A6'], ['A2', 'A3']],
  ['vt-d-yurchenko-racc', 'D', 'Yurchenko Raccolto', 1.8, ['A2', 'A3', 'A4', 'A5', 'A6'], ['A3', 'A4']],
  ['vt-d-yurchenko-carp', 'D', 'Yurchenko Carpiato', 2.0, ['A3', 'A4', 'A5', 'A6'], ['A3', 'A4']],
  ['vt-d-yurchenko-teso', 'D', 'Yurchenko Teso', 2.8, ['A4', 'A5', 'A6'], ['A4']],
  ['vt-d-rond-half-rib', 'D', 'Rondata 1/2 giro e ribaltata', 1.4, ['A4', 'A5', 'A6']],
  ['vt-d-rond-half-rib-racc', 'D', 'Rondata 1/2 giro e ribaltata + salto av. Raccolto', 2.2, ['A5', 'A6']],
];

function buildA1Skill(tuple: A1Tuple): Skill {
  const [apparatus, row, text, expandedIt, opts] = tuple;
  const dv = opts?.dv ?? 0.5;
  const kind = opts?.kind ?? 'COMPULSORY_ROW';
  return {
    id: `gam-gold:2026:A1:${apparatus}:R${row}`,
    source: 'FGI_GAM_GOLD_2026',
    discipline: 'MAG',
    apparatus,
    codeNumber: `A1 R${row}`,
    nameEn: text,
    nameIt: text,
    difficultyValue: dv,
    isDismount: opts?.isDismount ?? false,
    hasLanding: opts?.hasLanding ?? false,
    shorthandSvgPath: null,
    gamMeta: {
      program: 'GOLD_A1',
      kind,
      apparatus,
      compulsoryRow: row,
      ...(opts?.phVariant ? { phVariant: opts.phVariant } : {}),
      ...(opts?.bonusGroup ? { bonusGroup: opts.bonusGroup } : {}),
      allowedLevels: ['A1'],
      expandedIt,
    },
    tags: ['GAM_GOLD', 'A1', kind === 'BONUS' ? 'BONUS' : 'COMPULSORY'],
    createdAt: '',
  };
}

function buildPrepSkill(tuple: PrepTuple): Skill {
  const [idSuffix, apparatus, elementGroup, dv, text, expandedIt, opts] = tuple;
  const allowedLevels = opts?.allowedLevels ? [...opts.allowedLevels] : ['A2', 'A3', 'A4', 'A5'];
  return {
    id: `gam-gold:2026:P:${idSuffix}`,
    source: 'FGI_GAM_GOLD_2026',
    discipline: 'MAG',
    apparatus,
    codeNumber: `P ${dv.toFixed(1).replace('.', ',')}`,
    elementGroup,
    nameEn: text,
    nameIt: text,
    difficultyValue: dv,
    isDismount: opts?.isDismount ?? (elementGroup === 4 && !opts?.noDismount),
    hasLanding: opts?.hasLanding ?? false,
    shorthandSvgPath: null,
    gamMeta: {
      program: 'GOLD_FREE',
      kind: 'PREP',
      apparatus,
      elementGroup,
      ...(opts?.noDismount ? { noDismount: true } : {}),
      ...(opts?.phVariant ? { phVariant: opts.phVariant } : {}),
      ...(opts?.countsAsElements ? { countsAsElements: opts.countsAsElements } : {}),
      allowedLevels,
      expandedIt,
    },
    tags: ['GAM_GOLD', 'PREP', `EG${elementGroup}`],
    createdAt: '',
  };
}

function buildGoldVault(tuple: VaultTuple): Skill {
  const [idSuffix, vaultGroup, text, dv, allowedLevels, bonusHighlightedLevels] = tuple;
  return {
    id: `gam-gold:2026:VT:${idSuffix}`,
    source: 'FGI_GAM_GOLD_2026',
    discipline: 'MAG',
    apparatus: 'VT',
    codeNumber: `Gr.${vaultGroup} · ${dv.toFixed(1).replace('.', ',')}`,
    elementGroup: VAULT_GROUP_NUM[vaultGroup],
    nameEn: text,
    nameIt: text,
    difficultyValue: dv,
    isDismount: false,
    hasLanding: true,
    shorthandSvgPath: null,
    gamMeta: {
      program: 'GOLD_FREE',
      kind: 'VAULT',
      apparatus: 'VT',
      vaultGroup,
      allowedLevels: [...allowedLevels],
      ...(bonusHighlightedLevels ? { bonusHighlightedLevels: [...bonusHighlightedLevels] } : {}),
      expandedIt: `${text} (Gruppo ${vaultGroup}, Valore ${dv.toFixed(1).replace('.', ',')})`,
    },
    tags: ['GAM_GOLD', 'VT', `GR_${vaultGroup}`],
    createdAt: '',
  };
}

export const GAM_GOLD_2026_SKILLS: readonly Skill[] = [
  ...A1_ROWS.map(buildA1Skill),
  ...PREP_ITEMS.map(buildPrepSkill),
  ...GOLD_VAULTS.map(buildGoldVault),
];

const GOLD_SKILL_BY_ID = new Map(GAM_GOLD_2026_SKILLS.map((s) => [s.id, s]));
registerFgiCatalogSkills(GAM_GOLD_2026_SKILLS);

type BonusTuple = readonly [
  id: string,
  apparatus: Exclude<GamApp, 'VT' | 'MT'>,
  group: string,
  labelIt: string,
  valueNote: string,
  allowedLevels: readonly GamGoldLevel[],
  phVariant?: GamSkillMeta['phVariant'],
];

const BONUS_ROWS: readonly BonusTuple[] = [
  // CL (FX)
  ['fx-gb1-staccata-vert', 'FX', 'GB1', 'Staccata sagittale dx/sx o frontale + verticale di impostazione 2"', 'A+B', ['A2']],
  ['fx-gb1-1mul-staccata', 'FX', 'GB1', '1 mulinello o 1 mulinello thomas + Staccata sagittale dx/sx o frontale + verticale di impostazione 2"', 'A+A+B', ['A3']],
  ['fx-gb1-russo', 'FX', 'GB1', 'Russo 360° o 540°', 'A', ['A4']],
  ['fx-gb1-2mul-staccata', 'FX', 'GB1', '2 mulinelli o 2 mulinelli thomas + Staccata sagittale dx/sx o frontale + verticale di impostazione 2"', 'A+A+B', ['A3', 'A4']],
  ['fx-gb1-circ-min-b', 'FX', 'GB1', 'Elemento circolare min B', 'B/C/D', ['A6']],
  ['fx-gb1-manna', 'FX', 'GB1', 'Manna', 'C', ['A6']],
  ['fx-gb1-manna-vert', 'FX', 'GB1', 'Dal Manna salire alla verticale 2"', 'D', ['A6']],
  ['fx-gb1-endo-gu', 'FX', 'GB1', 'Endo a gambe unite alla verticale 2"', 'C', ['A6']],
  ['fx-gb1-squadra-max-vert', 'FX', 'GB1', 'Dalla squadra massima 2" salire alla verticale 2"', 'C', ['A6']],
  ['fx-gb2-rib1-rib2', 'FX', 'GB2', 'Ribaltata a 1 + Ribaltata a 2', '0.1+A', ['A2']],
  ['fx-gb2-rib-flic', 'FX', 'GB2', 'Ribaltata + Flic flac avanti', 'A', ['A2', 'A3']],
  ['fx-gb2-rib-flic-racc', 'FX', 'GB2', 'Ribaltata + Flic flac avanti + Salto avanti raccolto', 'A+A', ['A3', 'A4']],
  ['fx-gb2-rib-teso', 'FX', 'GB2', 'Ribaltata + salto avanti teso', 'A+B', ['A5']],
  ['fx-gb3-rond-2flic', 'FX', 'GB3', 'Rondata + Flic flac dietro + Flic flac dietro', '0.0+A', ['A2']],
  ['fx-gb3-rond-tempo-flic', 'FX', 'GB3', 'Rondata + Salto tempo + Flic flac dietro', '0.0+0.2+A', ['A3']],
  ['fx-gb3-rond-flic-tempo-flic', 'FX', 'GB3', 'Rondata + Flic flac dietro + Salto tempo + Flic flac dietro', '0.0+A+0.2', ['A4']],
  ['fx-gb3-rond-flic-tempo-teso', 'FX', 'GB3', 'Rondata + Flic flac dietro + Salto tempo + Salto dietro teso', '0.0+A+0.2+0.2', ['A4', 'A5']],
  ['fx-gb3-rond-flic-doppio', 'FX', 'GB3', 'Rondata + Flic flac dietro + Doppio salto dietro raccolto', 'A+C', ['A6']],
  ['fx-gb4-rond-flic-teso', 'FX', 'GB4', 'Rondata + Flic flac dietro + salto dietro teso', '0.0+A+0.2', ['A3']],
  ['fx-gb4-av-teso-180-360', 'FX', 'GB4', 'Salto avanti teso 180° o 360°', 'B/C', ['A4']],
  ['fx-gb4-d-teso-360-540', 'FX', 'GB4', 'Salto dietro teso 360° o 540°', 'B/C', ['A4']],
  ['fx-gb4-av-teso-540', 'FX', 'GB4', 'Salto avanti teso 540°', 'C', ['A4', 'A5']],
  ['fx-gb4-d-teso-720', 'FX', 'GB4', 'Salto dietro teso 720°', 'C', ['A4', 'A5']],
  ['fx-gb4-av-teso-720', 'FX', 'GB4', 'Salto avanti teso min 720°', 'D/E', ['A5', 'A6']],
  ['fx-gb4-d-teso-900', 'FX', 'GB4', 'Salto dietro teso min 900°', 'D/E', ['A5', 'A6']],
  ['fx-gb5-av-racc', 'FX', 'GB5', 'Salto avanti raccolto', 'A', ['A2']],
  ['fx-gb5-d180-av-teso', 'FX', 'GB5', 'Salto dietro teso 180° + Salto avanti teso', 'B+B', ['A5']],
  ['fx-gb5-av-av-teso', 'FX', 'GB5', 'Salto avanti teso + Salto avanti teso', 'B', ['A5']],
  ['fx-gb5-d540-900-av-teso', 'FX', 'GB5', 'Salto dietro teso 540° o 900° + Salto avanti teso', 'C/D+B', ['A5', 'A6']],
  ['fx-gb5-av-c-av-teso', 'FX', 'GB5', 'Salto avanti teso con avv. min C + Salto avanti teso (o viceversa)', 'C/D+B o B+C/D', ['A5', 'A6']],

  // CM (PH) - Cavallo SENZA Maniglie (A2, A3, A4)
  ['ph-csm-gb2-1mul-td', 'PH', 'GB2', '1 mulinello TRASVERSALE DORSALE su un’estremità', 'A', ['A2'], 'CSM'],
  ['ph-csm-gb2-5mul-td', 'PH', 'GB2', '5 mulinelli TRASVERSALE DORSALE su un’estremità', 'A', ['A3'], 'CSM'],
  ['ph-csm-gb2-3mul-centr', 'PH', 'GB2', '3 mulinelli TRASVERSALE CENTRALE (tra i 2 nastri)', '0.2', ['A3', 'A4'], 'CSM'],
  ['ph-csm-gb3-1mul-tf', 'PH', 'GB3', '1 mulinello TRASVERSALE FRONTALE su un’estremità', 'A', ['A2'], 'CSM'],
  ['ph-csm-gb3-1mul-long', 'PH', 'GB3', '1 mulinello LONGITUDINALE su un’estremità', 'A', ['A2'], 'CSM'],
  ['ph-csm-gb3-12-23-trasp-t', 'PH', 'GB3', '1/2 o 2/3 trasporto TRASVERSALE avanti o indietro (anche Thomas)', 'B', ['A2', 'A3'], 'CSM'],
  ['ph-csm-gb3-12-trasp-l', 'PH', 'GB3', '1/2 trasporto LONGITUDINALE (anche Thomas)', 'A', ['A3'], 'CSM'],
  ['ph-csm-gb3-33-trasp-ta', 'PH', 'GB3', '3/3 trasporto TRASVERSALE AVANTI (anche Thomas)', '0.3', ['A3', 'A4'], 'CSM'],
  ['ph-csm-gb3-33-trasp-td', 'PH', 'GB3', '3/3 trasporto TRASVERSALE DIETRO (anche Thomas)', '0.3', ['A3', 'A4'], 'CSM'],
  ['ph-csm-gb3-33-trasp-l', 'PH', 'GB3', '3/3 trasporto LONGITUDINALE (anche Thomas)', 'C', ['A3', 'A4'], 'CSM'],
  ['ph-csm-gb4-half-pivot-indef', 'PH', 'GB4', '1/2 pivot (n° indefinito mulinelli)', '0.1', ['A2'], 'CSM'],
  ['ph-csm-gb4-half-pivot-2mul', 'PH', 'GB4', 'Qualsiasi 1/2 pivot in 2 mulinelli', 'B', ['A2'], 'CSM'],
  ['ph-csm-gb4-perno-front', 'PH', 'GB4', 'Perno frontale (rot. spalle 180°)', 'A', ['A2', 'A3'], 'CSM'],
  ['ph-csm-gb4-perno-dors', 'PH', 'GB4', 'Perno dorsale (rot. spalle 180°)', 'A', ['A2', 'A3'], 'CSM'],
  ['ph-csm-gb4-pelle', 'PH', 'GB4', 'Pelle (richiesto passaggio appoggio trasv. dors.)', 'B', ['A3'], 'CSM'],
  ['ph-csm-gb4-2perno-front', 'PH', 'GB4', 'Perno frontale + Perno frontale', 'A', ['A4'], 'CSM'],
  ['ph-csm-gb4-2perno-dors', 'PH', 'GB4', 'Perno dorsale + Perno dorsale', 'A', ['A4'], 'CSM'],
  ['ph-csm-gb4-perno-petto-long', 'PH', 'GB4', 'Perno di petto dal mulinello LONGITUDINALE (rot. spalle 180°)', 'A', ['A3', 'A4'], 'CSM'],
  ['ph-csm-gb5-russo-180', 'PH', 'GB5', 'Russo 180° TRASVERSALE (no uscita)', 'A', ['A2'], 'CSM'],
  ['ph-csm-gb5-russo-360-540', 'PH', 'GB5', 'Russo 360° o 540° TRASVERSALE (no uscita)', 'A', ['A2', 'A3'], 'CSM'],
  ['ph-csm-gb5-russo-mul-russo', 'PH', 'GB5', 'Russo 360° + mulinello + russo 360° TRASVERSALE (ev. + tedesco uscita)', 'A+A(+A)', ['A4'], 'CSM'],

  // CM (PH) - Cavallo CON Maniglie (A5, A6)
  ['ph-ccm-gb1-preforb-forb', 'PH', 'GB1', 'Pre-forbice + forbice senza oscillazioni intermedie (front. o dors.)', '0.0+A', ['A5'], 'CCM'],
  ['ph-ccm-gb1-forb-forb', 'PH', 'GB1', 'Forbice + forbice senza oscillazioni intermedie (front. o dors.)', 'A', ['A6'], 'CCM'],
  ['ph-ccm-gb3-1mul-man', 'PH', 'GB3', '1 mulinello su una maniglia', 'B', ['A5'], 'CCM'],
  ['ph-ccm-gb3-stockli-dir-b', 'PH', 'GB3', 'Stockli diretto B', 'B', ['A5'], 'CCM'],
  ['ph-ccm-gb3-perno-scend-sal', 'PH', 'GB3', 'Perno a scendere + Perno a salire', 'A', ['A5'], 'CCM'],
  ['ph-ccm-gb3-1mul-13trasp', 'PH', 'GB3', '1 mulinello su una maniglia + 1/3 di trasporto dietro', 'B+A', ['A5', 'A6'], 'CCM'],
  ['ph-ccm-gb3-punta-12-23trasp', 'PH', 'GB3', 'Dalla punta salita in maniglia in mulinello 1/4 giro + 1/2 o 2/3 trasp. dietro trasv. (anche mul. interm.)', 'B+B', ['A5', 'A6'], 'CCM'],
  ['ph-ccm-gb4-stockli-dir-a', 'PH', 'GB4', 'Stockli diretto A', 'B', ['A5'], 'CCM'],
  ['ph-ccm-gb4-pelle', 'PH', 'GB4', 'Pelle', 'B', ['A5'], 'CCM'],
  ['ph-ccm-gb4-trasp-perno-sal', 'PH', 'GB4', 'Trasporto laterale + Perno a salire (anche mul. interm.)', 'A+A', ['A5', 'A6'], 'CCM'],
  ['ph-ccm-gb4-trasp-stockli-sal', 'PH', 'GB4', 'Trasporto laterale + Stockli a salire (anche mul. interm.)', 'A+B', ['A5', 'A6'], 'CCM'],
  ['ph-ccm-gb4-pelle-perno-scend', 'PH', 'GB4', 'Pelle + Perno a scendere (anche mul. interm.)', 'B+A', ['A5', 'A6'], 'CCM'],
  ['ph-ccm-gb4-pelle-stockli-scend', 'PH', 'GB4', 'Pelle + Stockli a scendere (anche mul. interm.)', 'B+B', ['A5', 'A6'], 'CCM'],
  ['ph-ccm-gb6-perno-inv-sup', 'PH', 'GB6', 'Perno/Stockli inverso + superare il cavallo (Uscita)', '0.1', ['A5'], 'CCM'],
  ['ph-ccm-gb6-perno-inv-vert', 'PH', 'GB6', 'Perno/Stockli inverso + Verticale (Uscita)', 'C/D/E', ['A5', 'A6'], 'CCM'],

  // AN (SR)
  ['sr-gb1-voltabr-d', 'SR', 'GB1', 'Voltabraccia dietro (squadrato o teso)', 'A', ['A2']],
  ['sr-gb1-voltabr-av', 'SR', 'GB1', 'Voltabraccia avanti (teso)', 'A', ['A2']],
  ['sr-gb1-2voltabr-d', 'SR', 'GB1', '2 Voltabraccia dietro consecutivi (squadrato o teso)', 'A', ['A3']],
  ['sr-gb1-2voltabr-av', 'SR', 'GB1', '2 Voltabraccia avanti consecutivi (teso)', 'A', ['A3']],
  ['sr-gb1-voltabr-d-av', 'SR', 'GB1', 'Voltabraccia dietro + 1/2 oscillazione + Voltabraccia avanti (teso)', 'A+A', ['A4']],
  ['sr-gb1-voltabr-av-d', 'SR', 'GB1', 'Voltabraccia avanti (teso) + 1/2 oscillazione + Voltabraccia dietro', 'A+A', ['A4']],
  ['sr-gb1-2voltabr-d-spalle', 'SR', 'GB1', '2 Voltabraccia dietro consecutivi con spalle sopra impugnatura', 'A', ['A5']],
  ['sr-gb1-2voltabr-av-spalle', 'SR', 'GB1', '2 Voltabraccia avanti consecutivi con spalle sopra impugnatura', 'A', ['A5']],
  ['sr-gb1-granv-d-pass', 'SR', 'GB1', 'Granvolta/capovolta dietro di passaggio alla verticale', 'B', ['A5', 'A6']],
  ['sr-gb1-granv-av-pass', 'SR', 'GB1', 'Granvolta avanti / slanciappoggio di passaggio alla verticale', 'B', ['A5', 'A6']],
  ['sr-gb1-granv-d-2s', 'SR', 'GB1', 'Granvolta dietro alla verticale 2"', 'C', ['A6']],
  ['sr-gb1-granv-av-2s', 'SR', 'GB1', 'Granvolta avanti alla verticale 2"', 'C', ['A6']],
  ['sr-gb2-entrata-carpea', 'SR', 'GB2', 'Entrata carpea', '0.0', ['A2']],
  ['sr-gb2-vert-impost', 'SR', 'GB2', 'Verticale d’impostazione a braccia tese (II.26 corpo squadrato)', 'B', ['A4', 'A5']],
  ['sr-gb3-3oscill', 'SR', 'GB3', '3 oscillazioni complete av/d o d/av (conteggio 3 elem.)', '0.0', ['A2']],
  ['sr-gb3-slanciapp-d', 'SR', 'GB3', 'Slanciappoggio dietro a braccia tese', 'A', ['A3', 'A4']],
  ['sr-gb3-capov-d-slancio', 'SR', 'GB3', 'Capovolta dietro di slancio all’appoggio a braccia tese', 'A', ['A4']],
  ['sr-gb3-honma', 'SR', 'GB3', 'Honma (no pen. se squadra g.u.)', 'B', ['A5']],
  ['sr-gb3-yamawaki', 'SR', 'GB3', 'Yamawaki', 'B', ['A6']],
  ['sr-gb4-squadra-2s', 'SR', 'GB4', 'Squadra a gambe unite 2"', 'A', ['A2']],
  ['sr-gb4-orizz-prona-2s', 'SR', 'GB4', 'Orizzontale prona in sospensione 2"', 'A', ['A3']],
  ['sr-gb4-gr3-min-b', 'SR', 'GB4', 'Un elemento del gruppo 3 valore min B', 'B+', ['A6']],
  ['sr-gb5-salto-d-teso', 'SR', 'GB5', 'Dall’oscillazione completa o 1/2 oscill., Salto dietro teso', 'A', ['A3']],
  ['sr-gb5-doppio-racc', 'SR', 'GB5', 'Doppio salto dietro raccolto', 'B', ['A4']],
  ['sr-gb5-doppio-racc-lib', 'SR', 'GB5', 'Doppio salto dietro raccolto libero', '0.2', ['A5']],
  ['sr-gb5-tsukahara-racc', 'SR', 'GB5', 'Tsukahara raccolto', 'C', ['A6']],

  // PP (PB)
  ['pb-gb1-seq-2oscill', 'PB', 'GB1', 'Elem. prep. Gr. 3 n.4 + 2 oscill. complete brachiali av/d', '0.0+0.0', ['A2']],
  ['pb-gb1-2oscill-vert', 'PB', 'GB1', '2 oscillazioni consecutive alla verticale 2"', 'A', ['A2']],
  ['pb-gb1-impenn-2brach', 'PB', 'GB1', 'Impennata + 2 oscill. complete brachiali sopra staggi d/av', 'A+0.0', ['A3']],
  ['pb-gb1-cambio-est', 'PB', 'GB1', 'Oscill. verticale 2" + Oscill. (o vert. 2") e cambio ESTERNO (consec.)', 'A+0.1', ['A3']],
  ['pb-gb1-impenn-45-colpo', 'PB', 'GB1', 'Impennata + 2 oscill. brachiali 45° d/av + 1/2 oscill. dietro + colpo di petto + oscill. vert. 2"', 'A+0.0+A+A', ['A4']],
  ['pb-gb1-cambio-int', 'PB', 'GB1', 'Oscill. o oscill. vert. 2" e cambio INTERNO', '(A)+0.1', ['A3', 'A4']],
  ['pb-gb1-colpo-cambio-int', 'PB', 'GB1', 'Colpo di petto + Oscill. (o vert. 2") e cambio INTERNO', 'A+(A)+0.1', ['A5']],
  ['pb-gb1-slancio-half-salt', 'PB', 'GB1', 'Slancio dietro con 1/2 giro saltato alla verticale', 'C', ['A5']],
  ['pb-gb2-dietrofront-orizz', 'PB', 'GB2', 'Dietro-front all’orizzontale', '0.1', ['A4']],
  ['pb-gb2-dietrofront-45', 'PB', 'GB2', 'Dietro-front a 45°', '0.2', ['A4', 'A5']],
  ['pb-gb2-half-diamidov', 'PB', 'GB2', '1/2 Diamidov e rientrare', '0.2', ['A4', 'A5']],
  ['pb-gb2-dietrofront', 'PB', 'GB2', 'Dietro-front', 'C', ['A5', 'A6']],
  ['pb-gb2-diamidov', 'PB', 'GB2', 'Diamidov', 'C', ['A5', 'A6']],
  ['pb-gb3-kip-lunga-sq', 'PB', 'GB3', 'Kip lunga + squadra 2" (consec.)', 'A+A', ['A2']],
  ['pb-gb3-granvolta', 'PB', 'GB3', 'Granvolta', 'C', ['A4', 'A5', 'A6']],
  ['pb-gb3-moy', 'PB', 'GB3', 'Moy', 'C', ['A4']],
  ['pb-gb4-semirov-kip-gd', 'PB', 'GB4', 'Oscill. sosp. semirovesciata av/d + Kip breve a g.d.', '0.1', ['A2']],
  ['pb-gb4-semirov-kip-sq-vert', 'PB', 'GB4', 'Oscill. sosp. semirovesciata av/d + Kip breve + squadra 2" + vert. d’impostazione', '0.2+A+B', ['A2', 'A3']],
  ['pb-gb4-semirov-kip-oscvert', 'PB', 'GB4', 'Oscill. sosp. semirovesciata av/d + Kip breve + oscill. verticale 2"', '0.2+A', ['A3', 'A4']],
  ['pb-gb4-controkip-app', 'PB', 'GB4', 'Controkip all’appoggio', 'B', ['A5']],
  ['pb-gb4-controkip-45', 'PB', 'GB4', 'Controkip a 45°', '0.2', ['A6']],
  ['pb-gb4-controkip-vert', 'PB', 'GB4', 'Controkip verticale', 'D', ['A6']],
  ['pb-gb5-salto-d-teso', 'PB', 'GB5', 'Salto dietro teso', 'A', ['A3']],
  ['pb-gb5-salto-av-carp', 'PB', 'GB5', 'Salto avanti carpiato', 'A', ['A3']],
  ['pb-gb5-doppio-d-racc', 'PB', 'GB5', 'Doppio salto dietro raccolto', 'C', ['A6']],
  ['pb-gb5-salto-av-carp-180', 'PB', 'GB5', 'Salto av. carpiato 180° (obblig. dal colpo di petto)', 'A', ['A6']],

  // SB (HB)
  ['hb-gb1-granv-petto', 'HB', 'GB1', 'Granvolta petto', 'A', ['A2']],
  ['hb-gb1-granv-dorso', 'HB', 'GB1', 'Granvolta dorso', 'A', ['A2']],
  ['hb-gb1-granv-d-cf-p', 'HB', 'GB1', 'Granvolta dorso + cambio successivo impugnature a 45° + granvolta petto', 'A+0.1+A', ['A2', 'A3']],
  ['hb-gb1-sl-av-d-45', 'HB', 'GB1', 'Slancio avanti cambio succ. dors/palm 45° + Slancio dietro cambio sim. palm/dors 45°', '0.1+0.1', ['A3', 'A4']],
  ['hb-gb1-3sl-succ-45', 'HB', 'GB1', 'Slancio avanti cambio sim. dors/palm 45° + Slancio dietro cambio sim. palm/dors 45° + Cambio di fronte avanti cambio succ. 45°', '0.1+0.1+0.1', ['A4', 'A5']],
  ['hb-gb1-3sl-sim-45', 'HB', 'GB1', 'Slancio avanti cambio sim. dors/palm 45° + Slancio dietro cambio sim. palm/dors 45° + Cambio di fronte avanti cambio sim. 45°', '0.1+0.1+0.1', ['A5', 'A6']],
  ['hb-gb2-kip-lunga-breve', 'HB', 'GB2', 'Kip lunga e slancio all’orizzontale + kip breve (consec.)', '0.1+0.1', ['A2']],
  ['hb-gb2-cf-succ-45', 'HB', 'GB2', 'Cambio di fronte avanti con cambio successivo impugnature a 45°', '0.1', ['A2', 'A3']],
  ['hb-gb2-cf-45-petto', 'HB', 'GB2', 'Cambio di fronte avanti cambio succ. 45° + Cambio a petto', '0.1+A', ['A4']],
  ['hb-gb2-slanciapp-granv-perno', 'HB', 'GB2', 'Slanciappoggio verticale + granvolta avanti (palmare) + perno scarso', 'A+A+0.1', ['A4', 'A5']],
  ['hb-gb2-tkatchev', 'HB', 'GB2', 'Tkatchev carpiato/divaricato', 'C', ['A6']],
  ['hb-gb2-kovacs', 'HB', 'GB2', 'Kovacs', 'D', ['A6']],
  ['hb-gb3-capov-orizz', 'HB', 'GB3', 'Capovolta all’orizzontale', '0.0', ['A2']],
  ['hb-gb3-capov-vert', 'HB', 'GB3', 'Capovolta alla verticale', 'A', ['A2', 'A3']],
  ['hb-gb3-endo-o-stalder', 'HB', 'GB3', 'Endo o Stalder (anche dall’appoggio)', 'B', ['A4']],
  ['hb-gb3-endo-e-stalder', 'HB', 'GB3', 'Endo e Stalder all’interno dell’esercizio', 'B e B', ['A5']],
  ['hb-gb3-adler', 'HB', 'GB3', 'Adler', 'C', ['A6']],
  ['hb-gb4-3oscill', 'HB', 'GB4', '3 oscillazioni complete (av/d) all’orizzontale (conteggio 3 elem.)', '0.0', ['A2']],
  ['hb-gb4-salto-d-teso', 'HB', 'GB4', 'Salto dietro teso', 'A', ['A2', 'A3']],
  ['hb-gb4-salto-d-teso-granv', 'HB', 'GB4', 'Salto dietro teso (dalla granvolta)', 'A', ['A3', 'A4']],
  ['hb-gb4-doppio-racc', 'HB', 'GB4', 'Doppio salto dietro raccolto', 'B', ['A4', 'A5']],
  ['hb-gb4-doppio-teso', 'HB', 'GB4', 'Doppio salto dietro teso', 'C', ['A5', 'A6']],
];

export const GAM_GOLD_BONUSES: readonly GamBonusDefinition[] = BONUS_ROWS.map(
  ([id, apparatus, group, labelIt, valueNote, allowedLevels, phVariant]): GamBonusDefinition => ({
    id: `gam-gold:bonus:${id}`,
    program: 'GOLD_FREE',
    apparatus,
    group,
    labelIt,
    valueNote,
    allowedLevels: [...allowedLevels],
    ...(phVariant ? { phVariant } : {}),
  }),
);

export function getGamGoldSkillById(id: string): Skill | undefined {
  return GOLD_SKILL_BY_ID.get(id);
}

export function getGamA1CompulsorySlots(apparatus: Apparatus): Skill[] {
  return GAM_GOLD_2026_SKILLS
    .filter(
      (s) =>
        s.gamMeta?.program === 'GOLD_A1' &&
        s.gamMeta.kind === 'COMPULSORY_ROW' &&
        s.apparatus === apparatus,
    )
    .sort((a, b) => (a.gamMeta?.compulsoryRow ?? 0) - (b.gamMeta?.compulsoryRow ?? 0));
}

export function getGamGoldSkillsForApparatus(
  apparatus: Apparatus,
  level: GamGoldLevel,
  opts?: { phNoPommels?: boolean },
): Skill[] {
  if (level === 'A1') {
    return GAM_GOLD_2026_SKILLS
      .filter((s) => s.gamMeta?.program === 'GOLD_A1' && s.apparatus === apparatus)
      .sort((a, b) => (a.gamMeta?.compulsoryRow ?? 0) - (b.gamMeta?.compulsoryRow ?? 0));
  }

  if (apparatus === 'VT') {
    return GAM_GOLD_2026_SKILLS.filter(
      (s) =>
        s.gamMeta?.program === 'GOLD_FREE' &&
        s.apparatus === 'VT' &&
        s.gamMeta.allowedLevels?.includes(level),
    );
  }

  // A6 cannot use P elements in free routines.
  if (level === 'A6') return [];

  return GAM_GOLD_2026_SKILLS.filter((s) => {
    const meta = s.gamMeta;
    if (!meta || meta.program !== 'GOLD_FREE' || meta.kind !== 'PREP') return false;
    if (s.apparatus !== apparatus) return false;
    if (meta.allowedLevels && !meta.allowedLevels.includes(level)) return false;
    if (apparatus === 'PH') {
      const wantVariant: GamSkillMeta['phVariant'] =
        level === 'A5' && !opts?.phNoPommels ? 'CCM' : 'CSM';
      if (meta.phVariant && meta.phVariant !== wantVariant) return false;
    }
    return true;
  });
}

export function getGamGoldBonusesForApparatus(
  apparatus: Apparatus,
  level: GamGoldLevel,
  opts?: { phNoPommels?: boolean },
): GamBonusDefinition[] {
  if (level === 'A1' || apparatus === 'VT' || apparatus === 'MT' || apparatus === 'UB' || apparatus === 'SB' || apparatus === 'BB') {
    return [];
  }
  if (apparatus === 'PH' && level === 'A5' && opts?.phNoPommels) {
    return [];
  }
  return GAM_GOLD_BONUSES.filter((b) => {
    if (b.apparatus !== apparatus) return false;
    if (!b.allowedLevels.includes(level)) return false;
    if (apparatus === 'PH') {
      const wantVariant: GamSkillMeta['phVariant'] =
        level === 'A5' || level === 'A6' ? 'CCM' : 'CSM';
      if (b.phVariant && b.phVariant !== wantVariant) return false;
    }
    return true;
  });
}

export function isCopSkillAllowedForGamGold(
  skill: Pick<Skill, 'difficultyLetter' | 'difficultyValue'>,
  level: GamGoldLevel,
): boolean {
  if (level === 'A1') return false;
  const maxLetter = GAM_GOLD_MAX_DIFFICULTY[level];
  if (skill.difficultyLetter) {
    return LETTER_ORDER[skill.difficultyLetter] <= LETTER_ORDER[maxLetter];
  }
  if (skill.difficultyValue !== undefined) {
    return skill.difficultyValue <= LETTER_VALUES[maxLetter] + 1e-9;
  }
  return true;
}
