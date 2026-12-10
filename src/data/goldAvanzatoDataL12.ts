import type {
  GoldAvanzatoCol,
  GoldAvanzatoSkillMeta,
  GoldAvanzatoTierGroup,
  GoldCopSlotRequirement,
} from '../types';

export interface GoldAvanzatoRawCell {
  tierGroup: GoldAvanzatoTierGroup;
  apparatus: GoldAvanzatoSkillMeta['apparatus'];
  row: number;
  rowLabel: string;
  column: GoldAvanzatoCol;
  subId?: string;
  value: number;
  text: string;
  expandedIt?: string;
  isGrey?: boolean;
  hasBonusB?: boolean;
  isNotaA?: boolean;
  isGiroDiPianta?: boolean;
  alternatives?: readonly string[];
  copRequirements?: readonly GoldCopSlotRequirement[];
}

export const GOLD_AVANZATO_L12_AND_VT_CELLS: readonly GoldAvanzatoRawCell[] = [
  // ================= VT L1 =================
  { tierGroup: 'L1', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'A', value: 5.5, text: 'Rincorsa: battuta in pedana + Salto Framezzo Raccolto + Salto in Estensione' },
  { tierGroup: 'L1', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'B', value: 6.5, text: 'Rincorsa: battuta in pedana + Verticale + arrivo supino' },
  { tierGroup: 'L1', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'C', value: 8.0, text: 'Ribaltata' },
  { tierGroup: 'L1', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'A', value: 5.5, text: 'Rincorsa: battuta in pedana + capovolta saltata' },
  { tierGroup: 'L1', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'B', value: 6.5, text: 'Rondata in pedana + spinta e arrivo supino' },
  { tierGroup: 'L1', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'C', value: 8.0, text: 'Rondata in pedana + flic flac' },

  // ================= VT L2 =================
  { tierGroup: 'L2', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'A', value: 8.0, text: 'Rincorsa: battuta in pedana + verticale e arrivo supino' },
  { tierGroup: 'L2', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'C', value: 10.0, text: 'Ribaltata' },
  { tierGroup: 'L2', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'B', value: 9.5, text: 'Rondata' },
  { tierGroup: 'L2', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'A', value: 8.0, text: 'Rondata in pedana + spinta e arrivo supino' },
  { tierGroup: 'L2', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'C', value: 10.0, text: 'Rondata in pedana + flic flac' },

  // ================= VT L3 =================
  { tierGroup: 'L3', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'A', value: 6.5, text: 'Rincorsa: battuta in pedana + verticale e arrivo supino' },
  { tierGroup: 'L3', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'C', value: 8.0, text: 'Ribaltata (80 cm)' },
  { tierGroup: 'L3', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'D', value: 9.0, text: 'Ribaltata (+40 cm)' },
  { tierGroup: 'L3', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'E', value: 9.5, text: 'Ribaltata con sup. 190 cm.' },
  { tierGroup: 'L3', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'A', value: 6.5, text: 'Ruota (arrivo laterale a gambe divaricate)' },
  { tierGroup: 'L3', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'B', value: 7.5, text: 'Rondata' },
  { tierGroup: 'L3', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'C', value: 8.0, text: 'Rondata (+40 cm)' },
  { tierGroup: 'L3', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'D', value: 9.0, text: 'Rondata con superam. 190 cm.' },
  { tierGroup: 'L3', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'A', value: 6.5, text: 'Rondata in pedana + spinta e arrivo supino' },
  { tierGroup: 'L3', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'C', value: 8.0, text: 'Rondata in pedana + flic flac (80 cm)' },
  { tierGroup: 'L3', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'D', value: 9.0, text: 'Rondata in pedana + flic flac (+40 cm)' },
  { tierGroup: 'L3', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'E', value: 9.5, text: 'Rondata in pedana + flic flac con superam. 190 cm.' },

  // ================= VT L4–L5 =================
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'A', value: 8.0, text: 'Rondata in pedana + flic flac' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'B', value: 8.5, hasBonusB: true, text: 'Yurchenko r', expandedIt: 'Yurchenko raccolto' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'C', value: 9.5, hasBonusB: true, text: 'Yurchenko k', expandedIt: 'Yurchenko carpiato' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'D', value: 10.0, hasBonusB: true, text: 'Yurchenko t', expandedIt: 'Yurchenko teso' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 1, rowLabel: 'Gruppo A', column: 'E', value: 10.5, isGrey: true, hasBonusB: true, text: 'Yurchenko t con 1 giro 360°', expandedIt: 'Yurchenko teso con 1 giro (360°)' },

  { tierGroup: 'L4_L5', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'A', value: 8.0, text: 'Rondata' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'B', value: 8.5, hasBonusB: true, text: 'Tsukahara r', expandedIt: 'Tsukahara raccolto' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'C', value: 9.5, hasBonusB: true, text: 'Tsukahara k', expandedIt: 'Tsukahara carpiato' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 2, rowLabel: 'Gruppo B', column: 'D', value: 10.0, hasBonusB: true, text: 'Tsukahara t', expandedIt: 'Tsukahara teso' },

  { tierGroup: 'L4_L5', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'A', value: 8.0, text: 'Ribaltata' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'B', subId: '1', value: 8.5, text: 'Rondata in pedana + flic con 180° al nel 1° volo + Ribaltata', expandedIt: 'Rondata in pedana + flic flac con 180° asse longitudinale nel 1° volo + ribaltata' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'B', subId: '2', value: 8.5, hasBonusB: true, text: 'Ribaltata + Salto av. r', expandedIt: 'Ribaltata + salto avanti raccolto' },
  { tierGroup: 'L4_L5', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'C', value: 9.5, hasBonusB: true, text: 'Ribaltata + Salto av. k', expandedIt: 'Ribaltata + salto avanti carpiato' },
  {
    tierGroup: 'L4_L5', apparatus: 'VT', row: 3, rowLabel: 'Gruppo C', column: 'E', value: 10.5, isGrey: true, hasBonusB: true,
    text: 'Rondata in pedana + flic con 180° al 1°v. + Ribaltata + salto av. r | Rondata in pedana + flic con 180° al 1°v. + Ribaltata s. avanti k',
    alternatives: [
      'Rondata in pedana + flic con 180° al 1°v. + Ribaltata + salto av. r',
      'Rondata in pedana + flic con 180° al 1°v. + Ribaltata s. avanti k',
    ],
  },

  // ================= UB L1–L2 =================
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 1, rowLabel: "Giri d'appoggio", column: 'A', value: 0.2, text: "Entrata: Capovolta d all'appoggio ritto frontale (part. libera)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 1, rowLabel: "Giri d'appoggio", column: 'B', value: 0.3, text: 'Giro addominale d' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 1, rowLabel: "Giri d'appoggio", column: 'C', value: 0.4, text: 'Tempo di capovolta (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 1, rowLabel: "Giri d'appoggio", column: 'E', value: 0.6, text: 'Tempo di capovolta (-45)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 1, rowLabel: "Giri d'appoggio", column: 'G', value: 0.8, text: 'Tempo di capovolta (+45)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 1, rowLabel: "Giri d'appoggio", column: 'I', value: 1.0, text: 'Capovolta (V)' },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 2, rowLabel: 'Giri di pianta e Transizioni S.I. - S.S.', column: 'B', value: 0.3, text: 'Da ritti SI: saltare alla sospensione allo SS' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 2, rowLabel: 'Giri di pianta e Transizioni S.I. - S.S.', column: 'C', value: 0.4, text: 'Slancio d posa dei piedi SI (per portarsi SS)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 2, rowLabel: 'Giri di pianta e Transizioni S.I. - S.S.', column: 'D', value: 0.5, text: 'Kippe SI | Kippe breve | Kippe SS', alternatives: ['Kippe SI', 'Kippe breve', 'Kippe SS'] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 2, rowLabel: 'Giri di pianta e Transizioni S.I. - S.S.', column: 'E', value: 0.6, isGiroDiPianta: true, text: 'Giro di pianta d a gambe unite piegate (*)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 2, rowLabel: 'Giri di pianta e Transizioni S.I. - S.S.', column: 'G', value: 0.8, isGiroDiPianta: true, text: "Giro di pianta d a gambe unite e tese dall'inizio alla fine del giro (*)" },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 3, rowLabel: 'Slanci indietro 1', column: 'B', value: 0.3, text: "Dall'appoggio: Slancio d a corpo teso gu (-O)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 3, rowLabel: 'Slanci indietro 1', column: 'D', value: 0.5, text: "Dall'appoggio: Slancio d a corpo teso gu (-45)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 3, rowLabel: 'Slanci indietro 1', column: 'F', value: 0.7, text: "Dall'app: Slancio d a corpo teso gu (+45)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 3, rowLabel: 'Slanci indietro 1', column: 'H', value: 0.9, text: "Dall'app.: Slancio d a corpo teso gu (V)" },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 4, rowLabel: 'Granvolte', column: 'B', value: 0.3, text: "SS.: dall'oscillazione salire all'appogg. in capov. a gam. tese" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 4, rowLabel: 'Granvolte', column: 'D', value: 0.5, text: 'MVP con arrivo in appoggio' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 4, rowLabel: 'Granvolte', column: 'E', value: 0.6, text: 'MVP con arrivo alla sospensione' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 4, rowLabel: 'Granvolte', column: 'F', value: 0.7, text: "MVP con arrivo alla sosp. + oscillazione + salire all'appogg. in capov. a gam. Tese" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 4, rowLabel: 'Granvolte', column: 'I', subId: '1', value: 1.0, text: "MVP con arrivo alla sospensione + salire all'appogg. in capov. a gam. Tese" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 4, rowLabel: 'Granvolte', column: 'I', subId: '2', value: 1.0, isGrey: true, text: 'Granvolta di petto' },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 5, rowLabel: 'Uscite', column: 'C', value: 0.4, text: '1 o più oscillazioni in sosp. SS + Salto: d r | d k', alternatives: ['1 o più oscillazioni in sosp. SS + Salto d r', '1 o più oscillazioni in sosp. SS + Salto d k'] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 5, rowLabel: 'Uscite', column: 'E', value: 0.6, text: 'Fioretto a gu' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 5, rowLabel: 'Uscite', column: 'G', value: 0.8, text: '1 o più oscillazioni in sosp. SS + Salto d a corpo teso' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 5, rowLabel: 'Uscite', column: 'I', value: 1.0, isGrey: true, text: 'Dallo Slancio d: Salto d a corpo teso' },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'A', value: 0.2, text: "Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata | Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale", alternatives: ["Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata", "Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale"] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'B', value: 0.3, text: 'Da ritti SI: saltare alla sospensione allo SS' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'C', value: 0.4, text: 'Slancio d posa dei piedi SI (per portarsi SS)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'D', value: 0.5, text: 'Kippe SI | Kippe breve | Kippe SS', alternatives: ['Kippe SI', 'Kippe breve', 'Kippe SS'] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'E', value: 0.6, isGrey: true, text: 'Gr P con 180° (+O) swing' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'G', value: 0.8, isGrey: true, text: 'Gr P con 180° (+45) swing' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'H', value: 0.9, isGrey: true, text: 'Gr P con 1/2 g (no swing)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 6, rowLabel: 'Mix', column: 'I', value: 1.0, isGrey: true, text: 'Gr P 180° (+45) + Gr P 180° (+45) swing | Granv. di dorso a gu | Granvolta di dorso a gu con 1/2 g. (180)°', alternatives: ['Gr P 180° (+45) + Gr P 180° (+45) swing', 'Granv. di dorso a gu', 'Granvolta di dorso a gu con 1/2 g. (180)°'] },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 7, rowLabel: 'Granvolte / Giri di Pianta', column: 'A', value: 0.2, text: "Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata | Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale", alternatives: ["Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata", "Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale"] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 7, rowLabel: 'Granvolte / Giri di Pianta', column: 'D', value: 0.5, text: 'Kippe SI | Kippe breve | Kippe SS', alternatives: ['Kippe SI', 'Kippe breve', 'Kippe SS'] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 7, rowLabel: 'Granvolte / Giri di Pianta', column: 'E', value: 0.6, isGiroDiPianta: true, text: 'Giro di pianta d a gambe unite piegate (*)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 7, rowLabel: 'Granvolte / Giri di Pianta', column: 'G', value: 0.8, isGiroDiPianta: true, text: "Giro di pianta d a gambe unite e tese dall'inizio alla fine del giro (*)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 7, rowLabel: 'Granvolte / Giri di Pianta', column: 'H', value: 0.9, isGrey: true, text: 'Gr P con 1/2 g (no swing)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 7, rowLabel: 'Granvolte / Giri di Pianta', column: 'I', value: 1.0, isGrey: true, text: 'Gr P 180° (+45) + Gr P 180° (+45) swing | Granv. di dorso a gu | Granvolta di dorso a gu con 1/2 g. (180)°', alternatives: ['Gr P 180° (+45) + Gr P 180° (+45) swing', 'Granv. di dorso a gu', 'Granvolta di dorso a gu con 1/2 g. (180)°'] },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 8, rowLabel: 'Stalder', column: 'A', value: 0.2, text: "Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata | Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale", alternatives: ["Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata", "Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale"] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 8, rowLabel: 'Stalder', column: 'C', value: 0.4, text: 'Stalder (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 8, rowLabel: 'Stalder', column: 'D', value: 0.5, text: 'Kippe SI | Kippe breve | Kippe SS', alternatives: ['Kippe SI', 'Kippe breve', 'Kippe SS'] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 8, rowLabel: 'Stalder', column: 'E', value: 0.6, text: 'Stalder (-45)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 8, rowLabel: 'Stalder', column: 'G', value: 0.8, text: 'Stalder (+45)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 8, rowLabel: 'Stalder', column: 'I', value: 1.0, text: 'Stalder (V)' },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 9, rowLabel: 'Giri / Giri di pianta', column: 'A', value: 0.2, text: "Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata | Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale", alternatives: ["Dall'app.: pass. lat. di 1 gamba arrivo in app. con g. infilata", "Dall'app. con g. infilata: 1/2 giro riunendo le gambe in app. ritto frontale"] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 9, rowLabel: 'Giri / Giri di pianta', column: 'C', value: 0.4, text: 'Giro pianta d (-O) (piantata)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 9, rowLabel: 'Giri / Giri di pianta', column: 'D', value: 0.5, text: 'Kippe SI | Kippe breve | Kippe SS', alternatives: ['Kippe SI', 'Kippe breve', 'Kippe SS'] },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 9, rowLabel: 'Giri / Giri di pianta', column: 'E', value: 0.6, text: 'Giro pianta d (-45) (piantata)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 9, rowLabel: 'Giri / Giri di pianta', column: 'G', value: 0.8, text: 'Giro pianta d (+45) (piantata)' },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 9, rowLabel: 'Giri / Giri di pianta', column: 'I', value: 1.0, text: 'Giro pianta d (V) (piantata)' },

  { tierGroup: 'L1_L2', apparatus: 'UB', row: 10, rowLabel: 'Slanci indietro 2', column: 'B', value: 0.3, text: "Dall'appoggio: Slancio d a gd e corpo squad. (-O)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 10, rowLabel: 'Slanci indietro 2', column: 'D', value: 0.5, text: "Dall'appoggio: Slancio d a gd e corpo squad. (-45)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 10, rowLabel: 'Slanci indietro 2', column: 'F', value: 0.7, text: "Dall'appoggio: Slancio d a gd e corpo squad. (+45)" },
  { tierGroup: 'L1_L2', apparatus: 'UB', row: 10, rowLabel: 'Slanci indietro 2', column: 'H', value: 0.9, text: "Dall'appoggio: Slancio d a gd e corpo squad. (V)" },

  // ================= SB L1–L2 =================
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 1, rowLabel: 'Capovolte ind.', column: 'A', value: 0.3, text: 'Slanciappoggio d + tempo di guizzo' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 1, rowLabel: 'Capovolte ind.', column: 'C', value: 0.5, text: 'Slanciappoggio d + giro addominale d + tempo di guizzo' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 1, rowLabel: 'Capovolte ind.', column: 'D', value: 0.6, text: 'Capov. d all\'app. libero (Ap d -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 1, rowLabel: 'Capovolte ind.', column: 'E', value: 0.7, text: 'Capovolta d all\'appoggio libero (Ap d -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 1, rowLabel: 'Capovolte ind.', column: 'F', value: 0.8, text: 'Capovolta d all\'appoggio libero (Ap d +45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 1, rowLabel: 'Capovolte ind.', column: 'H', value: 1.0, hasBonusB: true, text: 'Capovolta d (V)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 2, rowLabel: 'Giri Endo a gambe divaricate', column: 'A', value: 0.3, text: 'Oscillazione in squadra divaricata rovesciata da a, d, a (Ap a) (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 2, rowLabel: 'Giri Endo a gambe divaricate', column: 'C', value: 0.5, text: 'Oscillazione in squadra divaricata rovesciata da a, d, a (Ap a) (+O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 2, rowLabel: 'Giri Endo a gambe divaricate', column: 'D', value: 0.6, text: 'Endo gd (Ap a -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 2, rowLabel: 'Giri Endo a gambe divaricate', column: 'E', value: 0.7, text: 'Endo gd (Ap a -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 2, rowLabel: 'Giri Endo a gambe divaricate', column: 'F', value: 0.8, text: 'Endo gd (Ap a +45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 2, rowLabel: 'Giri Endo a gambe divaricate', column: 'H', value: 1.0, hasBonusB: true, text: 'Endo gd (V)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 3, rowLabel: 'Giri Stalder a gambe divaricate', column: 'A', value: 0.3, text: 'Oscillazione in squadra divaricata rovesciata da d, a, d (Ap d) (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 3, rowLabel: 'Giri Stalder a gambe divaricate', column: 'C', value: 0.5, text: 'Oscillazione in squadra divaricata rovesciata da d, a, d (Ap d) (+O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 3, rowLabel: 'Giri Stalder a gambe divaricate', column: 'D', value: 0.6, text: 'Stalder gd (Ap d -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 3, rowLabel: 'Giri Stalder a gambe divaricate', column: 'E', value: 0.7, text: 'Stalder gd (Ap d -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 3, rowLabel: 'Giri Stalder a gambe divaricate', column: 'F', value: 0.8, text: 'Stalder gd (Ap d +45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 3, rowLabel: 'Giri Stalder a gambe divaricate', column: 'H', value: 1.0, hasBonusB: true, text: 'Stalder gd (V)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 4, rowLabel: 'Giri di pianta dietro', column: 'A', value: 0.3, text: "Dall' oscillazione d, posa dei piedi e oscillare a, d (Ap d) (-O)" },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 4, rowLabel: 'Giri di pianta dietro', column: 'C', value: 0.5, text: "Dall' oscillazione d, posa dei piedi e oscillare a, d (Ap d) (+O)" },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 4, rowLabel: 'Giri di pianta dietro', column: 'D', value: 0.6, text: 'Giro di pianta gu d (Ap d -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 4, rowLabel: 'Giri di pianta dietro', column: 'E', value: 0.7, text: 'Giro di pianta gu d (Ap d -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 4, rowLabel: 'Giri di pianta dietro', column: 'F', value: 0.8, text: 'Giro di pianta gu d (Ap d +45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 4, rowLabel: 'Giri di pianta dietro', column: 'H', value: 1.0, hasBonusB: true, text: 'Giro di pianta gu d (Ap d V)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 5, rowLabel: 'Giri di pianta avanti', column: 'A', value: 0.3, text: "Dall' oscillazione a, posa dei piedi e oscillare d, a (Ap a) (-O)" },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 5, rowLabel: 'Giri di pianta avanti', column: 'C', value: 0.5, text: "Dall' oscillazione a, posa dei piedi e oscillare d, a (Ap a) (+O)" },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 5, rowLabel: 'Giri di pianta avanti', column: 'D', value: 0.6, text: 'Giro di pianta gu a (Ap a -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 5, rowLabel: 'Giri di pianta avanti', column: 'E', value: 0.7, text: 'Giro di pianta gu a (Ap a -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 5, rowLabel: 'Giri di pianta avanti', column: 'F', value: 0.8, text: 'Giro di pianta gu a (Ap a +45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 5, rowLabel: 'Giri di pianta avanti', column: 'H', value: 1.0, hasBonusB: true, text: 'Giro di pianta gu a (Ap a V)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 6, rowLabel: 'Granvolte di petto', column: 'A', value: 0.3, text: '"Frustata" a (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 6, rowLabel: 'Granvolte di petto', column: 'B', value: 0.4, text: '"Frustata" a (-45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 6, rowLabel: 'Granvolte di petto', column: 'C', value: 0.5, text: '"Frustata" a (+45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 6, rowLabel: 'Granvolte di petto', column: 'D', value: 0.6, text: '1 Granvolta petto' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 6, rowLabel: 'Granvolte di petto', column: 'F', value: 0.8, isNotaA: true, text: 'Nota A + F d + F a + F d + Granv. di Petto' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 6, rowLabel: 'Granvolte di petto', column: 'H', value: 1.0, isNotaA: true, text: 'Nota A + F d + Granvolta di Petto' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 7, rowLabel: 'Granvolte di dorso', column: 'A', value: 0.3, text: '"Frustata" d gu (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 7, rowLabel: 'Granvolte di dorso', column: 'B', value: 0.4, text: '"Frustata" d gu (-45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 7, rowLabel: 'Granvolte di dorso', column: 'C', value: 0.5, text: '"Frustata" d gu (+45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 7, rowLabel: 'Granvolte di dorso', column: 'D', value: 0.6, text: '1 Granvolta dorso' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 7, rowLabel: 'Granvolte di dorso', column: 'E', value: 0.7, isNotaA: true, text: 'Nota A + F d + F a + F d + F a + Granv.di Dorso' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 7, rowLabel: 'Granvolte di dorso', column: 'G', value: 0.9, isNotaA: true, text: 'Nota A + F d + F a + Granvolta di Dorso' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 8, rowLabel: 'Giri Endo uniti', column: 'A', value: 0.3, text: 'Oscillazione in squadra unita rovesciata da a, d, a (Ap a) (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 8, rowLabel: 'Giri Endo uniti', column: 'B', value: 0.4, text: 'Oscillazione in squadra unita rovesciata da a, d, a (Ap a) (+O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 8, rowLabel: 'Giri Endo uniti', column: 'D', value: 0.6, text: 'Giro di p.a + Endo gu + giro di p. a (Ap a -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 8, rowLabel: 'Giri Endo uniti', column: 'E', value: 0.7, text: 'Endo gu (Ap a -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 8, rowLabel: 'Giri Endo uniti', column: 'G', value: 0.9, text: 'Giro di pianta a + Endo gu + giro di pianta a (Ap a -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 8, rowLabel: 'Giri Endo uniti', column: 'H', value: 1.0, text: 'Endo gu (Ap a -45 o più)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 9, rowLabel: 'Giri Stalder uniti', column: 'A', value: 0.3, text: 'Oscillazione in squadra unita rovesciata da d, a, d (Ap d) (-O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 9, rowLabel: 'Giri Stalder uniti', column: 'B', value: 0.4, text: 'Oscillazione in squadra unita rovesciata da d, a, d (Ap d) (+O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 9, rowLabel: 'Giri Stalder uniti', column: 'D', value: 0.6, text: 'Giro di p.d + Stalder gu + giro di p.d (Ap d -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 9, rowLabel: 'Giri Stalder uniti', column: 'E', value: 0.7, text: 'Stalder gu (Ap d -O)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 9, rowLabel: 'Giri Stalder uniti', column: 'G', value: 0.9, text: 'Giro di pianta d + Stalder gu + giro di pianta d (Ap d -45)' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 9, rowLabel: 'Giri Stalder uniti', column: 'H', value: 1.0, text: 'Stalder gu (Ap d -45 o più)' },

  { tierGroup: 'L1_L2', apparatus: 'SB', row: 10, rowLabel: 'Ultimo elemento', column: 'A', value: 0.3, text: 'Slanciappoggio d (-O) + arrivo in appoggio' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 10, rowLabel: 'Ultimo elemento', column: 'C', value: 0.5, text: 'Slanciappoggio d (-45) + arrivo in appoggio' },
  { tierGroup: 'L1_L2', apparatus: 'SB', row: 10, rowLabel: 'Ultimo elemento', column: 'F', value: 0.8, text: 'Kippe con arrivo in appoggio' },

  // ================= BB L1–L2 =================
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'A', value: 0.2, text: 'se + Salto r' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'C', value: 0.4, text: 'Enj + salto del Cosacco' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'D', value: 0.5, text: 'Enj + Sissone (con arrivo in Arabesque)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'E', value: 0.6, text: 'Enj sul posto + Salto del Cosacco' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'F', value: 0.7, isGrey: true, text: 'Enj con cambio + S. del Cosacco' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'G', value: 0.8, isGrey: true, text: 'Enj con cambio + Sissonne (arrivo in Arabesque)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 1, rowLabel: 'Serie ginnica', column: 'H', value: 0.9, isGrey: true, text: 'Enj con cambio + Enj sul posto' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'A', value: 0.2, text: '1/2 giro (180°) su 2 piedi in relevè' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'B', value: 0.3, text: '1/2 giro (180°) in passé' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'C', value: 0.4, text: '1/2 giro (180°) con g t max 30° -O | 1/2 giro (180°) in accosciata', alternatives: ['1/2 giro (180°) con g t max 30° -O', '1/2 giro (180°) in accosciata'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'E', value: 0.6, text: '1/2 giro (180°) con g t a 90°' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'F', value: 0.7, text: '1 giro (360°) in passè o g. libera' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'G', value: 0.8, text: '1 giro (360°) con g t max 30° -O' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 2, rowLabel: 'Piroette', column: 'H', value: 0.9, isGrey: true, text: '1 giro (360°) in accosciata' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'A', value: 0.2, text: 'Ponte' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'B', value: 0.3, text: 'Capovolta d (partenza e arrivo liberi)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'C', value: 0.4, text: 'Ponte + Rovesciata d' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'D', value: 0.5, text: 'Rovesciata d' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'E', value: 0.6, text: 'Rovesciata d (partenza con una g t a +90°)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'F', value: 0.7, text: 'Rovesciata d (partenza con g t a +90°) con arrivo in Arabesque' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'G', value: 0.8, isGrey: true, text: 'Flic d smezzato' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'H', value: 0.9, isGrey: true, text: 'Verticale + Flic d smezzato' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 3, rowLabel: 'Acro. 1 (dietro)', column: 'I', value: 1.0, isGrey: true, text: '2 Flic d smezzati' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 4, rowLabel: 'Acro. 2 (avanti - laterale)', column: 'A', value: 0.2, text: 'Capovolta a (partenza-arrivo liberi)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 4, rowLabel: 'Acro. 2 (avanti - laterale)', column: 'C', value: 0.4, text: 'Tic tac con partenza a' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 4, rowLabel: 'Acro. 2 (avanti - laterale)', column: 'D', value: 0.5, text: 'Rovesciata a (partenza-arrivo liberi) | Ruota', alternatives: ['Rovesciata a (partenza-arrivo liberi)', 'Ruota'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 4, rowLabel: 'Acro. 2 (avanti - laterale)', column: 'G', value: 0.8, text: 'Rovesciata a arrivo con 1 g t a +90°' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'B', value: 0.3, text: 'Verticale in Divaricata Sagittale 135° (discesa libera)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'C', value: 0.4, text: 'Verticale in Divaricata Sagittale 180° (discesa libera)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'D', value: 0.5, text: 'Ruota' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'E', value: 0.6, text: 'Rondata' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'F', value: 0.7, text: 'Rondata + se (no uscita)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'G', value: 0.8, isGrey: true, text: 'Rovesciata d da seduta' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'H', value: 0.9, isGrey: true, text: 'Capovolta d in Verticale' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 5, rowLabel: 'Acro. 3', column: 'I', value: 1.0, isGrey: true, text: 'Salto d r a gambe unite | Salto d k a gambe unite', alternatives: ['Salto d r a gambe unite', 'Salto d k a gambe unite'] },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'A', value: 0.2, text: 'se con 180° al | Salto r', alternatives: ['se con 180° al', 'Salto r'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'B', value: 0.3, text: 'Salto del Cosacco' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'C', value: 0.4, text: 'Sissone (con arrivo in Arabesque)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'D', value: 0.5, text: 'Enj "A" (con arrivo in Arabesque) | Salto r con 1/2 giro (180°)', alternatives: ['Enj "A" (con arrivo in Arabesque)', 'Salto r con 1/2 giro (180°)'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'E', value: 0.6, text: 'Enj sul posto | Salto Divaricato', alternatives: ['Enj sul posto', 'Salto Divaricato'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'G', value: 0.8, isGrey: true, text: 'se con 360° al' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'H', value: 0.9, isGrey: true, text: 'Enj con cambio (arrivo in Arabesque)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 6, rowLabel: 'Salti Ginnici', column: 'I', value: 1.0, isGrey: true, text: 'Johnson | Enj sul posto con 180° al', alternatives: ['Johnson', 'Enj sul posto con 180° al'] },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'A', value: 0.2, text: 'Salto del Gatto + Verticale con sforbiciata' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'B', value: 0.3, text: 'Verticale in Divaricata Sagittale 135° + Sissonne con arrivo in Arabesque' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'D', value: 0.5, text: 'Ruota' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'E', value: 0.6, text: 'Ruota + se' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'F', value: 0.7, text: 'Verticale in Divaricata Sagittale (180°) + Sissonne con arrivo in Arabesque' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'G', value: 0.8, isGrey: true, text: 'Rovesciata d + Sissonne con arrivo in Arabesque' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 7, rowLabel: 'Serie miste', column: 'I', value: 1.0, isGrey: true, text: 'Enj sul posto + Flic d smezzato' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'A', value: 0.2, text: 'Posizione in Passè | Pos. g t a (max 30° -O)', alternatives: ['Posizione in Passè', 'Pos. g t a (max 30° -O)'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'B', value: 0.3, text: 'Posizione g impugnata a (meno di 180°)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'C', value: 0.4, text: 'Posizione g tesa a 90°' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'D', value: 0.5, text: 'Posizione g impugnata a 180°' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'E', value: 0.6, text: 'Posizione Passe in Relevè' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'F', value: 0.7, text: 'Posizione accosciata (cosacco con gluteo staccato dal tallone) in relevè' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'G', value: 0.8, text: 'Posizione g tesa a 90° in Relevè' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 8, rowLabel: 'Studio Piroette (tenute 4")', column: 'I', value: 1.0, isGrey: true, text: 'Posizione g impugnata a 180° in Relevè' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'A', value: 0.2, text: 'Rondata con appog. mani estemità trave' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'B', value: 0.3, text: 'Salto a r' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'C', value: 0.4, text: 'Da fermo: Salto d r' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'D', value: 0.5, text: 'Da fermo: Rondata + se (no pre-salto)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'F', value: 0.7, text: 'Passo dx + passo sx + Rondata dx + se (o viceversa) (no pre-salto)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'G', value: 0.8, isGrey: true, text: 'Rondata + salto d r' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 9, rowLabel: 'Uscite', column: 'I', value: 1.0, isGrey: true, text: 'Rondata + salto d r con apertura a corpo t' },

  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'A', value: 0.2, text: 'pt: Entrata in squadra divar. (passaggio trave a g piegate) o pl: Entrata in squadra divar. | Spaccata frontale', alternatives: ['pt: Entrata in squadra divar. (passaggio trave a g piegate) o pl: Entrata in squadra divar.', 'Spaccata frontale'] },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'B', value: 0.3, text: 'pt: Entrata in squadra divaricata (passaggio trave a g t)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'C', value: 0.4, text: 'pt: Entrata in squadra divaricata tenuta 2" (passaggio trave a g t)' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'D', value: 0.5, text: 'pt: Dalla squadra divaricata vi e discesa in squadra divaricata' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'E', value: 0.6, text: 'pt: Dalla squadra divaricata vi e discesa in squadra divaricata tenuta 2"' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'G', value: 0.8, text: 'pt: Dalla squadra div. vi (2") e discesa in squadra div. tenuta 2"' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'H', value: 0.9, text: 'Dalla squadra div. in posizione longitudinale vi e discesa in squadra div.' },
  { tierGroup: 'L1_L2', apparatus: 'BB', row: 10, rowLabel: 'Entrate', column: 'I', value: 1.0, text: 'Dalla squadra div. in posizione longitudinale vi (2") e discesa in squadra div. tenuta 2"' },

  // ================= FX L1–L2 =================
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 1, rowLabel: 'Passaggio di danza (tutti spinta 1 piede e diversi)', column: 'B', value: 0.3, text: 'Salto del Gatto + Enjambeè' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 1, rowLabel: 'Passaggio di danza (tutti spinta 1 piede e diversi)', column: 'D', value: 0.5, text: 'Enjambeè + Enjambeè con 1/4 di giro alla divaricata laterale (in questo ordine)' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 1, rowLabel: 'Passaggio di danza (tutti spinta 1 piede e diversi)', column: 'E', value: 0.6, text: 'Enjambeè + Enjambe Cambio' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 1, rowLabel: 'Passaggio di danza (tutti spinta 1 piede e diversi)', column: 'G', value: 0.8, text: 'Enjambeè Cambio + Johnson (in questo ordine)' },
  {
    tierGroup: 'L1_L2', apparatus: 'FX', row: 1, rowLabel: 'Passaggio di danza (tutti spinta 1 piede e diversi)', column: 'H', value: 0.9, isGrey: true,
    text: '1 salto ginnico Sp.1p. "B" + 1 salto ginnico Sp.1p. "C"',
    copRequirements: [
      { label: 'Salto ginnico Sp.1p. "B"', exactLetter: 'B', category: 'DANCE', singleLegTakeoff: true },
      { label: 'Salto ginnico Sp.1p. "C"', exactLetter: 'C', category: 'DANCE', singleLegTakeoff: true },
    ],
  },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'A', value: 0.2, text: 'Rovesciata d' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'B', value: 0.3, text: 'Rondata + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'C', value: 0.4, text: 'flic d | flic d smezzato', alternatives: ['flic d', 'flic d smezzato'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'E', value: 0.6, text: 'Rondata + flic + salto d r | Rondata + flic + salto d k', alternatives: ['Rondata + flic + salto d r', 'Rondata + flic + salto d k'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'F', value: 0.7, text: 'Rondata + flic + salto d r con apertura a corpo t' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'G', value: 0.8, text: 'Rondata + flic + salto d t' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 2, rowLabel: 'Acro. 1', column: 'I', value: 1.0, isGrey: true, text: 'Rondata + flic + salto d t con 360°' },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 3, rowLabel: 'Acro. 2', column: 'A', value: 0.2, text: 'Ruota' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 3, rowLabel: 'Acro. 2', column: 'B', value: 0.3, text: 'Da fermi piedi pari uniti: Presalto + Rondata + Salto div. Carpiato' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 3, rowLabel: 'Acro. 2', column: 'D', value: 0.5, text: 'Rondata + flic + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 3, rowLabel: 'Acro. 2', column: 'E', value: 0.6, text: 'Rondata + 2 flic + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 3, rowLabel: 'Acro. 2', column: 'F', value: 0.7, text: 'Rondata + 3 flic + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 3, rowLabel: 'Acro. 2', column: 'H', value: 0.9, isGrey: true, text: "Rond.+ st + flic + rim (anche con l'inserim. di 1 flic dopo rondata)" },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'A', value: 0.2, text: 'Rovesciata a' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'C', value: 0.4, text: 'Flic a | Salto a r', alternatives: ['Flic a', 'Salto a r'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'D', value: 0.5, text: 'Ribaltata + Salto a r' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'E', value: 0.6, text: 'Salto a r + Salto a r' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'F', value: 0.7, text: 'Salto a t' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'G', value: 0.8, text: 'Ribaltata + Salto a t' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'H', value: 0.9, isGrey: true, text: 'Salto a t + Salto a t' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 4, rowLabel: 'Acro. 3', column: 'I', value: 1.0, isGrey: true, text: 'Ribaltata + salto a t con 360°' },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 5, rowLabel: 'Acro. 4', column: 'A', value: 0.2, text: 'Verticale + capovolta a' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 5, rowLabel: 'Acro. 4', column: 'B', value: 0.3, text: 'Ribaltata a ad 1 g' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 5, rowLabel: 'Acro. 4', column: 'D', value: 0.5, text: 'Ribaltata a a gu + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 5, rowLabel: 'Acro. 4', column: 'G', value: 0.8, isGrey: true, text: 'Salto a r smezzato + Rondata + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 5, rowLabel: 'Acro. 4', column: 'H', value: 0.9, isGrey: true, text: 'Salto a r smezzato + Rondata + flic + rim' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 5, rowLabel: 'Acro. 4', column: 'I', value: 1.0, isGrey: true, text: 'Salto a r smezzato + Rondata + flic + salto: d r | d k | d t', alternatives: ['Salto a r smezzato + Rondata + flic + salto d r', 'Salto a r smezzato + Rondata + flic + salto d k', 'Salto a r smezzato + Rondata + flic + salto d t'] },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'A', value: 0.2, text: 'Salto del Gatto' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'B', value: 0.3, text: 'Enjambeè (anche con 1/4 g.) | Fouettè con arrivo in Arabesque', alternatives: ['Enjambeè (anche con 1/4 g.)', 'Fouettè con arrivo in Arabesque'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'C', value: 0.4, text: 'Enjambeè Cambio' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'D', value: 0.5, text: 'Salto girato' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'E', value: 0.6, text: 'Johnson' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'F', value: 0.7, text: 'Enjambeè ad Anello' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'G', value: 0.8, isGrey: true, text: 'Enjambeè cambio ad Anello' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'H', value: 0.9, isGrey: true, text: 'Enjambeè cambio con 180° al' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 6, rowLabel: 'Salti ginnici spinta a 1 piede', column: 'I', value: 1.0, isGrey: true, text: 'Strug' },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'A', value: 0.2, text: 'Salto r (anche con 180°) | se (anche con 180°)', alternatives: ['Salto r (anche con 180°)', 'se (anche con 180°)'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'B', value: 0.3, text: 'Sissonne | Salto del Cosacco', alternatives: ['Sissonne', 'Salto del Cosacco'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'C', value: 0.4, text: 'Salto k divaricato | Salto del Cosacco con 1/2g | Enjam sul posto', alternatives: ['Salto k divaricato', 'Salto del Cosacco con 1/2g', 'Enjam sul posto'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'D', value: 0.5, text: 'Sissonne ad Anello | Salto k div. 1/2g | enj con 1/2g', alternatives: ['Sissonne ad Anello', 'Salto k div. 1/2g', 'enj con 1/2g'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'E', value: 0.6, text: 'Salto r con 360° | se con 360°', alternatives: ['Salto r con 360°', 'se con 360°'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'F', value: 0.7, isGrey: true, text: 'Salto del Montone | Salto del Cosacco con 360°', alternatives: ['Salto del Montone', 'Salto del Cosacco con 360°'] },
  {
    tierGroup: 'L1_L2', apparatus: 'FX', row: 7, rowLabel: 'Salti ginnici spinta a 2 piedi', column: 'H', value: 0.9, isGrey: true,
    text: 'Salto artistico con spinta a 2 piedi "C"',
    copRequirements: [{ label: 'Salto artistico sp.2p. "C"', exactLetter: 'C', category: 'DANCE', twoFootTakeoff: true }],
  },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'A', value: 0.2, text: '1/2 g. (180°): in passè | impugnando g lib. (apertura 135°) | con g lib. tesa max 30° -O | in accosciata (g libera tesa)', alternatives: ['1/2 g. (180°): in passè', '1/2 g. (180°): impugnando g lib. (apertura 135°)', '1/2 g. (180°): con g lib. tesa max 30° -O', '1/2 g. (180°): in accosciata (g libera tesa)'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'B', value: 0.3, text: '1/2 g. (180°): con g lib. tesa a 90° | impugnando g lib. (apertura 180°)', alternatives: ['1/2 g. (180°): con g lib. tesa a 90°', '1/2 g. (180°): impugnando g lib. (apertura 180°)'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'C', value: 0.4, text: '1 giro (360°): in passè | con g libera tesa max 30° -O | in accosciata (g libera tesa)', alternatives: ['1 giro (360°): in passè', '1 giro (360°): con g libera tesa max 30° -O', '1 giro (360°): in accosciata (g libera tesa)'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'D', value: 0.5, text: '1 giro (360°) in passé + passo gt e slancio gamba a (tutto in relevé)' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'F', value: 0.7, text: '1 giro (360°): con g lib. tesa a 90° | impugnando g lib. (apertura 180°)', alternatives: ['1 giro (360°): con g lib. tesa a 90°', '1 giro (360°): impugnando g lib. (apertura 180°)'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'G', value: 0.8, isGrey: true, text: '2 giri (720°) in passè' },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 8, rowLabel: 'Piroette', column: 'H', value: 0.9, isGrey: true, text: '2 giri (720°) in passé + passo gt e slancio gamba a (tutto in relevé)' },

  { tierGroup: 'L1_L2', apparatus: 'FX', row: 9, rowLabel: 'Piroette in combinazione', column: 'A', value: 0.2, text: "1/2 giro (180°) in passé + passo gt e 1/2 giro (180°) in passé sull'altra gamba" },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 9, rowLabel: 'Piroette in combinazione', column: 'C', value: 0.4, text: 'Piroetta (360°) in passè + passo gt + Piroetta con 180° in passè | Piroetta (360°) con g libera tesa max 30° -O + passo gt + Piroetta con 180° in passè', alternatives: ['Piroetta (360°) in passè + passo gt + Piroetta con 180° in passè', 'Piroetta (360°) con g libera tesa max 30° -O + passo gt + Piroetta con 180° in passè'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 9, rowLabel: 'Piroette in combinazione', column: 'D', value: 0.5, text: 'Piroetta (360°) in passè + passo gt + Piroetta con 360° in passè | Piroetta (360°) con g libera tesa max 30° -O + passo gt + Piroetta con 360° in passè', alternatives: ['Piroetta (360°) in passè + passo gt + Piroetta con 360° in passè', 'Piroetta (360°) con g libera tesa max 30° -O + passo gt + Piroetta con 360° in passè'] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 9, rowLabel: 'Piroette in combinazione', column: 'F', value: 0.7, text: 'Piroetta "B" + passo gt e 1/2 giro (180°) in passè', copRequirements: [{ label: 'Piroetta "B"', exactLetter: 'B', category: 'TURN' }] },
  { tierGroup: 'L1_L2', apparatus: 'FX', row: 9, rowLabel: 'Piroette in combinazione', column: 'G', value: 0.8, isGrey: true, text: 'Piroetta "B" + passo gt e Piroetta 360° in passè', copRequirements: [{ label: 'Piroetta "B"', exactLetter: 'B', category: 'TURN' }] },
  {
    tierGroup: 'L1_L2', apparatus: 'FX', row: 9, rowLabel: 'Piroette in combinazione', column: 'H', value: 0.9, isGrey: true,
    text: 'Piroetta "B" + passo gt e Piroetta "B"',
    copRequirements: [
      { label: '1ª Piroetta "B"', exactLetter: 'B', category: 'TURN' },
      { label: '2ª Piroetta "B"', exactLetter: 'B', category: 'TURN' },
    ],
  },
];
