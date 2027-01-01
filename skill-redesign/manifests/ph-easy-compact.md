# PH Easy Deterministic Batch (23 Skills)

Source: `ph-easy-manifest.json` (48 pending PH total; 25 hard skills excluded).
Engine: `PhRotationSegment` + `phGrip` (5-zone PH anchors) + 61 verified PH poses (`poses.json`).

## Russian Wendeswings (11) — template: `cop-mag-PH-IV.1`
- `cop-mag-PH-II.97` | leather | 180°/270° (also w/ travel)
- `cop-mag-PH-II.103` | leather | 360°/540°
- `cop-mag-PH-II.104` | leather | 720°/900°
- `cop-mag-PH-II.105` | leather | 1080°+
- `cop-mag-PH-II.110` | 1 pommel / between | 180°/270°
- `cop-mag-PH-II.111` | 1 pommel / between | 360°/540°
- `cop-mag-PH-II.112` | 1 pommel / between | 720°/900°
- `cop-mag-PH-II.113` | 1 pommel / between | 1080°+
- `cop-mag-PH-IV.7` | end dismount | 360°/540°
- `cop-mag-PH-IV.8` | end dismount | 720°/900°
- `cop-mag-PH-IV.9` | end dismount | 1080°+

## Direct Stöckli A/B (3) — `PhRotationSegment`
- `cop-mag-PH-II.38` | `dsa` | pommels / pommel between hands
- `cop-mag-PH-II.40` | `dsa` | outside pommels
- `cop-mag-PH-II.44` | `dsb` | pommels

## Kehr / Sohn (4) — `PhRotationSegment`
- `cop-mag-PH-II.55` | `kehr` | double rear (kehr)
- `cop-mag-PH-II.56` | `sohn` | 270° on 1 pommel, cross→side
- `cop-mag-PH-II.57` | `sohn` | 270° on 1 pommel, side→cross
- `cop-mag-PH-II.58` | `kehr` | 1/1 turn on 1 pommel

## Reverse Stöckli / Bezugo (3) — `PhRotationSegment`
- `cop-mag-PH-II.68` | `reverse_stockli` | 180° (or 270° from 1 pommel)
- `cop-mag-PH-II.69` | `bezugo` | 270° from 2 pommels to cross on 1 pommel
- `cop-mag-PH-II.71` | `reverse_stockli` | 360° on 1 pommel

## Czechkehre (2) — `PhRotationSegment`
- `cop-mag-PH-II.74` | `czechkehre` | pommels / pommel between hands
- `cop-mag-PH-II.76` | `czechkehre` | outside pommels

## Quick PH Rules
- CCW circles pair with CW spindles (`+Δtwist`, `twistArrow.dir: +1`); CCW `orbitArrow` uses decreasing angles (`330→35`).
- Closed-leg poses: `legsTogether: false`, `abd: -2`.
- `twistArrow.labelOffset` is in **3D world meters**, never pixels.
- Russian verticality: shoulders plumb over hands (`twist: 90, pitch: 0, roll: 44, lSh/rSh: [44, 0, 0]`).
