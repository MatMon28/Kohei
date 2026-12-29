/**
 * Kohei Skill Redesign — v3 Deterministic Catalog Clustering & Tier Assignment
 *
 * Scans `public/data/cop-mag-2025.json` and `public/data/cop-wag-2025.json` (1,306 skills),
 * classifies reference media (`ok` | `skip-missing` | `skip-shorthand`), groups skills by
 * apparatus + archetype, matches existing `families/*_v2.json`, and assigns authoring tier:
 *   - Tier A: clean `extends` match to a locked v2 family (batch 3-5 per 1-turn `flash_lite`)
 *   - Tier B: custom v3 segment composition / new archetype (1 skill per 1-turn `flash`)
 *
 * Outputs `skill-redesign/cache/clusters/<APP>.json` and `summary.json`.
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs
 *   node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs --apparatus HB,PB --json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classifyReference, loadCatalogMap, redesignRoot, repoRoot } from './prep-references.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const clustersDir = path.join(redesignRoot, 'cache/clusters');

function loadV2FamilyIds() {
  const famDir = path.join(redesignRoot, 'families');
  const set = new Set();
  if (!fs.existsSync(famDir)) return set;
  for (const f of fs.readdirSync(famDir)) {
    if (f.endsWith('_v2.json')) set.add(path.basename(f, '.json'));
  }
  return set;
}

/**
 * Deterministically assigns an archetype, matched v2 family (if clean Tier A extends),
 * and model tier (`A` | `B`) from CoP catalog metadata.
 */
export function classifySkillCluster(entry, availableFamilies = loadV2FamilyIds()) {
  const app = String(entry.apparatus ?? '').toUpperCase();
  const name = String(entry.nameEn ?? '').toLowerCase();
  const hasHold = /\(\s*2\s*s\.?\s*\)|\b2\s*s\./i.test(name);

  let archetype = `${app.toLowerCase()}_general`;
  let matchedFamily = null;
  let tier = 'B';

  if (app === 'VT') {
    if (/round-off.*flic-flac|yurchenko/i.test(name) && !/1\/2\s*turn\s*on|arabian/i.test(name)) {
      archetype = 'vt_yurchenko';
      matchedFamily = 'vt_yurchenko_v2';
      tier = 'A';
    } else if (/tsukahara|kasamatsu|1\/4|1\/2\s*turn\s*on/i.test(name)) {
      archetype = 'vt_tsukahara';
      tier = 'B';
    } else if (/handspring/i.test(name)) {
      archetype = 'vt_handspring';
      tier = 'B';
    }
  } else if (app === 'FX') {
    if (/arabian/i.test(name)) {
      archetype = 'fx_arabian';
      tier = 'B';
    } else if (/double\s+salto\s+backward|salto\s+backward.*salto\s+backward/i.test(name)) {
      archetype = 'fx_double_back';
      matchedFamily = 'fx_double_back_v2';
      tier = 'A';
    } else if (/salto\s+forward/i.test(name)) {
      archetype = 'fx_salto_forward';
      tier = 'B';
    } else if (/salto\s+backward/i.test(name)) {
      archetype = 'fx_salto_backward';
      tier = 'B';
    } else if (/leap|jump|hop|turn|pirouette|scale|balance/i.test(name)) {
      archetype = 'fx_dance';
      tier = 'B';
    } else if (hasHold || /handstand|press|v-sit|manna|planche/i.test(name)) {
      archetype = 'fx_strength_hold';
      tier = 'B';
    }
  } else if (app === 'HB') {
    if (/tkatchev/i.test(name) && /straight/i.test(name)) {
      archetype = 'hb_tkatchev_straight';
      matchedFamily = 'hb_tkatchev_straight_v2';
      tier = 'B'; // upgraded in v3 to single-bar-sequence + back uprise
    } else if (/tkatchev/i.test(name)) {
      archetype = 'hb_tkatchev';
      matchedFamily = 'hb_tkatchev_v2';
      tier = 'B';
    } else if (/kovacs|kolman|cassina|gaylord|gienger|jaeger|markelov|yamawaki|def\b/i.test(name)) {
      archetype = 'hb_release_over_bar';
      tier = 'B';
    } else if (/giant|adler|endo|stalder|weyler|hop|pirouette/i.test(name)) {
      archetype = 'hb_swing_inbar';
      tier = 'B';
    } else if (entry.isDismount) {
      archetype = 'hb_dismount';
      tier = 'B';
    }
  } else if (app === 'UB') {
    if (/pak\b/i.test(name)) {
      archetype = 'ub_pak';
      matchedFamily = 'ub_pak_v2';
      tier = 'A';
    } else if (/sole\s+circle|toe-on|toe on|nabieva|derwael/i.test(name)) {
      archetype = 'ub_sole_circle_release';
      tier = 'B';
    } else if (/shaposhnikova|maloney|chow|van leeuwen|komova|ricna|tkatchev|jaeger|gienger/i.test(name)) {
      archetype = 'ub_release_transition';
      tier = 'B';
    } else if (entry.isDismount) {
      archetype = 'ub_dismount';
      tier = 'B';
    }
  } else if (app === 'PB') {
    if (/diamidov|healy|stutz|pirouette|1\/4|1\/2\s*turn\s*to\s*handstand/i.test(name)) {
      archetype = 'pb_pirouette';
      tier = 'B';
    } else if (/to upper arm/i.test(name)) {
      archetype = 'pb_to_upper_arm';
      tier = 'B';
    } else if (/moy\b|bhavsar|tippelt/i.test(name)) {
      archetype = 'pb_moy';
      matchedFamily = 'pb_moy_v2';
      tier = 'B';
    } else if (entry.isDismount) {
      archetype = 'pb_dismount';
      tier = 'B';
    } else {
      archetype = 'pb_swing_support';
      tier = 'B';
    }
  } else if (app === 'PH') {
    if (/handstand/i.test(name)) {
      archetype = 'ph_handstand';
      tier = 'B';
    } else if (/spindle/i.test(name)) {
      archetype = /1\/1|360/i.test(name) ? 'ph_spindle_full' : 'ph_spindle_half';
      matchedFamily = 'ph_spindle_v2';
      tier = 'B';
    } else if (/circle|flair/i.test(name) && !/travel|russian|flop|busnari|stockli|stöckli|kehr|sohn|bezugo|wu|dismount/i.test(name)) {
      archetype = 'ph_circle_flair';
      matchedFamily = 'ph_circle_flair_v2';
      tier = 'A';
    } else if (/russian|travel|stockli|stöckli|kehr|flop|scissors/i.test(name)) {
      archetype = 'ph_travel_rotation';
      tier = 'B';
    }
  } else if (app === 'SR') {
    if (/azarian|honma|felge|uprise|kip|swing\s+to|roll\s+to|press\s+to/i.test(name)) {
      archetype = 'sr_transition_to_hold';
      tier = 'B';
    } else if (hasHold && /cross|swallow|maltese|planche|lever|support\s+scale|v-sit|l-sit/i.test(name)) {
      archetype = 'sr_static_hold';
      matchedFamily = 'sr_support_hold_v2';
      tier = /inverted/i.test(name) ? 'B' : 'A';
    } else if (entry.isDismount) {
      archetype = 'sr_dismount';
      tier = 'B';
    }
  } else if (app === 'BB') {
    if (/leap|jump|hop|ring|sheep|wolf|stag|split/i.test(name)) {
      archetype = 'bb_dance_leap';
      tier = 'B';
    } else if (/round-off.*mount|mount|springboard|in front of beam/i.test(name)) {
      archetype = 'bb_mount';
      matchedFamily = 'bb_ro_mount_v2';
      tier = 'B';
    } else if (/turn|pirouette|wolf turn/i.test(name)) {
      archetype = 'bb_turn';
      tier = 'B';
    } else if (/salto|aerial|flic-flac|handspring|onodi/i.test(name)) {
      archetype = 'bb_acro';
      tier = 'B';
    }
  }

  if (matchedFamily && !availableFamilies.has(matchedFamily)) {
    matchedFamily = null;
    tier = 'B';
  }

  return { archetype, matchedFamily, tier };
}

export function buildCatalogClusters({ apparatusFilter = null, writeFiles = true } = {}) {
  const catalogMap = loadCatalogMap(repoRoot);
  const availableFamilies = loadV2FamilyIds();
  const byApp = new Map();
  const totals = { total: 0, ok: 0, 'skip-missing': 0, 'skip-shorthand': 0, tierA: 0, tierB: 0 };

  for (const entry of catalogMap.values()) {
    const app = String(entry.apparatus ?? '').toUpperCase();
    if (apparatusFilter && !apparatusFilter.has(app)) continue;

    const ref = classifyReference(entry, repoRoot);
    const cls = ref.refStatus === 'ok'
      ? classifySkillCluster(entry, availableFamilies)
      : { archetype: 'skipped', matchedFamily: null, tier: 'SKIP' };

    const rec = {
      id: entry.id,
      discipline: entry.discipline,
      apparatus: app,
      elementGroup: entry.elementGroup ?? null,
      codeNumber: entry.codeNumber ?? null,
      nameEn: entry.nameEn,
      isDismount: Boolean(entry.isDismount),
      refStatus: ref.refStatus,
      origRel: ref.origRel,
      origBytes: ref.bytes,
      archetype: cls.archetype,
      matchedFamily: cls.matchedFamily,
      tier: cls.tier,
    };

    if (!byApp.has(app)) byApp.set(app, []);
    byApp.get(app).push(rec);

    totals.total += 1;
    totals[ref.refStatus] = (totals[ref.refStatus] ?? 0) + 1;
    if (cls.tier === 'A') totals.tierA += 1;
    if (cls.tier === 'B') totals.tierB += 1;
  }

  const perAppSummary = {};
  if (writeFiles) fs.mkdirSync(clustersDir, { recursive: true });

  for (const [app, list] of [...byApp.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    list.sort((a, b) => a.id.localeCompare(b.id));
    const archetypeCounts = {};
    const statusCounts = { ok: 0, 'skip-missing': 0, 'skip-shorthand': 0, tierA: 0, tierB: 0 };
    for (const r of list) {
      statusCounts[r.refStatus] = (statusCounts[r.refStatus] ?? 0) + 1;
      if (r.tier === 'A') statusCounts.tierA += 1;
      if (r.tier === 'B') statusCounts.tierB += 1;
      archetypeCounts[r.archetype] = (archetypeCounts[r.archetype] ?? 0) + 1;
    }
    perAppSummary[app] = { total: list.length, ...statusCounts, archetypes: archetypeCounts };
    if (writeFiles) {
      fs.writeFileSync(
        path.join(clustersDir, `${app}.json`),
        `${JSON.stringify({ apparatus: app, summary: perAppSummary[app], skills: list }, null, 2)}\n`,
        'utf8'
      );
    }
  }

  const summary = { generatedAt: new Date().toISOString(), totals, apparatus: perAppSummary };
  if (writeFiles) {
    fs.writeFileSync(path.join(clustersDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  }
  return summary;
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const argv = process.argv.slice(2);
  let apparatusFilter = null;
  let asJson = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--apparatus' && argv[i + 1]) {
      apparatusFilter = new Set(argv[++i].split(',').map((s) => s.trim().toUpperCase()).filter(Boolean));
    } else if (argv[i] === '--json') {
      asJson = true;
    }
  }
  const summary = buildCatalogClusters({ apparatusFilter, writeFiles: true });
  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`Clustered ${summary.totals.total} CoP skills: ok=${summary.totals.ok} (Tier A=${summary.totals.tierA}, Tier B=${summary.totals.tierB}), skip-missing=${summary.totals['skip-missing']}, skip-shorthand=${summary.totals['skip-shorthand']}\n`);
    for (const [app, s] of Object.entries(summary.apparatus)) {
      console.log(`  ${app.padEnd(3)} total=${String(s.total).padStart(3)}  ok=${String(s.ok).padStart(3)}  A=${String(s.tierA).padStart(3)}  B=${String(s.tierB).padStart(3)}  miss=${String(s['skip-missing']).padStart(2)}  short=${String(s['skip-shorthand']).padStart(2)}`);
    }
  }
}
