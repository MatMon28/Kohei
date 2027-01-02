/**
 * Kohei Skill Redesign — v3 Deterministic Catalog Clustering, Family Mapping & Status Index
 *
 * Scans `public/data/cop-mag-2025.json` and `public/data/cop-wag-2025.json` (1,306 skills),
 * classifies reference media (`ok` | `skip-missing` | `skip-shorthand`), checks completed
 * skills under `skill-redesign/skills/`, matches all verified `families/*_v{2,3}.json`,
 * and writes:
 *   - `skill-redesign/cache/clusters/<APP>.json` & `summary.json` (machine-readable)
 *   - `skill-redesign/CATALOG_STATUS.md` (compact human/LLM status & family-to-skills index)
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs
 *   node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs --apparatus HB,PB --json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classifyReference, loadCatalogMap, redesignRoot, repoRoot } from './prep-references.mjs';
import { getIdenticalPartner, getVerySimilarGroup, loadOverlaps } from '../../../../skill-redesign/engine/overlaps.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const clustersDir = path.join(redesignRoot, 'cache/clusters');
export const statusMdPath = path.join(redesignRoot, 'CATALOG_STATUS.md');

export function loadVerifiedFamilyIds() {
  const famDir = path.join(redesignRoot, 'families');
  const set = new Set();
  if (!fs.existsSync(famDir)) return set;
  for (const f of fs.readdirSync(famDir)) {
    if (f.endsWith('_v3.json') || f.endsWith('_v2.json')) {
      set.add(path.basename(f, '.json'));
    }
  }
  return set;
}

export function loadCompletedSkills() {
  const skillsRoot = path.join(redesignRoot, 'skills');
  const map = new Map();
  if (!fs.existsSync(skillsRoot)) return map;
  for (const entry of fs.readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const batchDir = entry.name;
    const dirAbs = path.join(skillsRoot, batchDir);
    for (const file of fs.readdirSync(dirAbs)) {
      if (!file.endsWith('.json')) continue;
      const fp = path.join(dirAbs, file);
      try {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        const id = parsed.id ?? path.basename(file, '.json');
        map.set(id, {
          id,
          batchDir,
          extends: parsed.extends ?? null,
          relPath: `skill-redesign/skills/${batchDir}/${file}`,
        });
      } catch {
        const id = path.basename(file, '.json');
        map.set(id, {
          id,
          batchDir,
          extends: null,
          relPath: `skill-redesign/skills/${batchDir}/${file}`,
        });
      }
    }
  }
  return map;
}

/**
 * Deterministically assigns an archetype, matched verified v3/v2 family,
 * and model tier (`A` | `B`) from CoP catalog metadata.
 */
export function classifySkillCluster(entry, availableFamilies = loadVerifiedFamilyIds()) {
  const app = String(entry.apparatus ?? '').toUpperCase();
  const name = String(entry.nameEn ?? '').toLowerCase();
  const hasHold = /\(\s*2\s*s\.?\s*\)|\b2\s*s\./i.test(name);

  let archetype = `${app.toLowerCase()}_general`;
  let matchedFamily = null;
  let tier = 'B';

  if (app === 'VT') {
    if (/round-off.*flic-flac|yurchenko/i.test(name) && !/1\/2\s*turn\s*on|arabian/i.test(name)) {
      archetype = 'vt_yurchenko';
      matchedFamily = availableFamilies.has('vt_yurchenko_v3') ? 'vt_yurchenko_v3' : 'vt_yurchenko_v2';
      tier = 'A';
    } else if (/tsukahara|kasamatsu|1\/4|1\/2\s*turn\s*on/i.test(name)) {
      archetype = 'vt_tsukahara';
      matchedFamily = 'vt_tsukahara_v3';
      tier = 'A';
    } else if (/handspring|yamashita/i.test(name)) {
      archetype = 'vt_handspring';
      matchedFamily = 'vt_handspring_v3';
      tier = 'A';
    }
  } else if (app === 'FX') {
    if (/arabian/i.test(name)) {
      archetype = 'fx_arabian';
      matchedFamily = availableFamilies.has('fx_arabian_v3') ? 'fx_arabian_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (/russian\s+wendeswing/i.test(name)) {
      archetype = 'fx_russian';
      matchedFamily = availableFamilies.has('fx_russian_v3') ? 'fx_russian_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (/flair|circle/i.test(name) && !/spindle/i.test(name)) {
      archetype = 'fx_circle_flair';
      matchedFamily = availableFamilies.has('fx_circle_flair_v3') ? 'fx_circle_flair_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (/double\s+salto\s+backward|salto\s+backward.*salto\s+backward/i.test(name)) {
      archetype = 'fx_double_back';
      matchedFamily = 'fx_double_back_v2';
      tier = 'A';
    } else if (/salto\s+forward/i.test(name)) {
      archetype = 'fx_salto_forward';
      matchedFamily = 'fx_salto_fwd_v3';
      tier = 'A';
    } else if (/salto\s+backward|tempo\s+salto/i.test(name)) {
      archetype = 'fx_salto_backward';
      matchedFamily = 'fx_salto_bwd_v3';
      tier = 'A';
    } else if (/handstand.*turn|turn.*handstand|roll\s+backward.*handstand|walkover\s+backward.*handstand/i.test(name)) {
      archetype = 'fx_hs_turn';
      matchedFamily = availableFamilies.has('fx_hs_turn_v3') ? 'fx_hs_turn_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (/handspring|flyspring|flic-flac|round-off|walkover|aerial|free\s*\(aerial\)/i.test(name)) {
      archetype = 'fx_acro';
      matchedFamily = availableFamilies.has('fx_acro_v3') ? 'fx_acro_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (/\bturn\b|pirouette|illusion/i.test(name) && !/leap|jump|hop/i.test(name)) {
      archetype = 'fx_turn';
      matchedFamily = availableFamilies.has('fx_turn_v3') ? 'fx_turn_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (/leap|jump|hop|tour\s+jet|sissone|stag|cat\s+leap|scissors/i.test(name)) {
      archetype = 'fx_leap';
      matchedFamily = availableFamilies.has('fx_leap_v3') ? 'fx_leap_v3' : null;
      tier = matchedFamily ? 'A' : 'B';
    } else if (hasHold || /handstand|press|v-sit|l-sit|manna|planche|scale|balance|split/i.test(name)) {
      archetype = 'fx_strength_hold';
      matchedFamily = 'fx_hold_v3';
      tier = 'A';
    }
  } else if (app === 'HB') {
    if (/tkatchev/i.test(name) && /straight/i.test(name)) {
      archetype = 'hb_tkatchev_straight';
      matchedFamily = 'hb_tkatchev_straight_v2';
      tier = 'A';
    } else if (/tkatchev/i.test(name)) {
      archetype = 'hb_tkatchev';
      matchedFamily = 'hb_tkatchev_v2';
      tier = 'A';
    } else if (/kovacs|kolman|cassina|gaylord|gienger|jaeger|markelov|yamawaki|def\b/i.test(name)) {
      archetype = 'hb_release_over_bar';
      tier = 'B';
    } else if (entry.isDismount) {
      archetype = 'hb_dismount';
      matchedFamily = 'hb_dismount_v3';
      tier = 'A';
    } else if (/giant|adler|endo|stalder|weyler|hop|pirouette|free\s+hip|uprise/i.test(name)) {
      archetype = 'hb_swing_inbar';
      matchedFamily = 'hb_giant_v3';
      tier = 'A';
    }
  } else if (app === 'UB') {
    if (/pak\b/i.test(name)) {
      archetype = 'ub_pak';
      matchedFamily = 'ub_pak_v2';
      tier = 'A';
    } else if (/sole\s+circle|toe-on|toe on|nabieva|derwael/i.test(name)) {
      archetype = 'ub_sole_circle_release';
      matchedFamily = 'ub_sole_circle_v3';
      tier = 'A';
    } else if (/shaposhnikova|maloney|chow|van leeuwen|komova|ricna|tkatchev|jaeger|gienger/i.test(name)) {
      archetype = 'ub_release_transition';
      tier = 'B';
    } else if (entry.isDismount) {
      archetype = 'ub_dismount';
      matchedFamily = 'ub_flyaway_v3';
      tier = 'A';
    } else if (/cast|clear\s+hip|free\s+hip|handstand|stalder|giant|kip/i.test(name)) {
      archetype = 'ub_cast_swing';
      matchedFamily = 'ub_cast_hs_v3';
      tier = 'A';
    }
  } else if (app === 'PB') {
    if (/moy\b|bhavsar|tippelt/i.test(name)) {
      archetype = 'pb_moy';
      matchedFamily = 'pb_moy_v2';
      tier = 'A';
    } else if (/diamidov|healy|stutz|pirouette|1\/4|1\/2\s*turn\s*to\s*handstand/i.test(name)) {
      archetype = 'pb_pirouette';
      matchedFamily = 'pb_swing_hs_v3';
      tier = 'B';
    } else if (/to upper arm|upper arm/i.test(name)) {
      archetype = 'pb_to_upper_arm';
      matchedFamily = 'pb_upper_arm_v3';
      tier = 'A';
    } else if (hasHold && /l-sit|v-sit|manna|planche|handstand|support|scale/i.test(name)) {
      archetype = 'pb_support_hold';
      matchedFamily = 'pb_support_hold_v3';
      tier = 'A';
    } else if (entry.isDismount) {
      archetype = 'pb_dismount';
      tier = 'B';
    } else {
      archetype = 'pb_swing_support';
      matchedFamily = 'pb_swing_hs_v3';
      tier = 'B';
    }
  } else if (app === 'PH') {
    if (/scissor/i.test(name)) {
      archetype = 'ph_scissor';
      matchedFamily = 'ph_scissor_v3';
      tier = 'A';
    } else if (/handstand/i.test(name)) {
      archetype = 'ph_handstand';
      tier = 'B';
    } else if (/spindle/i.test(name)) {
      archetype = /1\/1|360/i.test(name) ? 'ph_spindle_full' : 'ph_spindle_half';
      matchedFamily = 'ph_spindle_v2';
      tier = 'A';
    } else if (/cross\s+support|on\s+(?:the\s+)?end|rearways/i.test(name)) {
      archetype = 'ph_cross_circle';
      matchedFamily = 'ph_cross_circle_v3';
      tier = 'A';
    } else if (/russian|travel|stockli|stöckli|kehr|flop|magyar|sivado|tong\s+fei|wu|busnari|sohn|bezugo/i.test(name)) {
      archetype = 'ph_travel_rotation';
      matchedFamily = 'ph_travel_v3';
      tier = 'B';
    } else if (/circle|flair/i.test(name)) {
      archetype = 'ph_circle_flair';
      matchedFamily = 'ph_circle_flair_v2';
      tier = 'A';
    }
  } else if (app === 'SR') {
    if (entry.isDismount) {
      archetype = 'sr_dismount';
      tier = 'B';
    } else if (/front\s+lever|back\s+lever|hang\s+scale|inverted\s+hang/i.test(name) && hasHold) {
      archetype = 'sr_lever_hold';
      matchedFamily = 'sr_lever_hold_v3';
      tier = 'A';
    } else if (hasHold && /l-sit|v-sit|straddled\s+l/i.test(name)) {
      archetype = 'sr_static_support';
      matchedFamily = 'sr_static_support_v3';
      tier = 'A';
    } else if (hasHold && /cross|swallow|maltese|planche|support\s+scale/i.test(name)) {
      archetype = 'sr_static_hold';
      matchedFamily = 'sr_support_hold_v2';
      tier = /inverted/i.test(name) ? 'B' : 'A';
    } else if (/uprise|dislocate|inlocate|swing\s+to/i.test(name)) {
      archetype = 'sr_uprise_swing';
      matchedFamily = 'sr_uprise_v3';
      tier = 'A';
    } else if (/azarian|honma|felge|kip|roll\s+to|press\s+to/i.test(name)) {
      archetype = 'sr_transition_to_hold';
      tier = 'B';
    }
  } else if (app === 'BB') {
    if (/round-off.*mount|mount|springboard|in front of beam/i.test(name)) {
      archetype = 'bb_mount';
      matchedFamily = 'bb_ro_mount_v2';
      tier = 'B';
    } else if (/leap|jump|hop|ring|sheep|wolf\s+jump|stag|split|sissone/i.test(name)) {
      archetype = 'bb_dance_leap';
      matchedFamily = 'bb_leap_v3';
      tier = 'A';
    } else if (/turn|pirouette/i.test(name)) {
      archetype = 'bb_turn';
      matchedFamily = 'bb_turn_v3';
      tier = 'A';
    } else if (/salto|aerial|flic-flac|handspring|cartwheel|handstand|walkover|onodi/i.test(name)) {
      archetype = 'bb_acro';
      matchedFamily = 'bb_acro_v3';
      tier = 'A';
    }
  }

  if (matchedFamily && !availableFamilies.has(matchedFamily)) {
    matchedFamily = null;
    tier = 'B';
  }

  return { archetype, matchedFamily, tier };
}

function truncateName(name, maxLen = 74) {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatDiffTag(r) {
  const gr = r.elementGroup != null ? `G${r.elementGroup}` : '';
  const diff = r.difficultyLetter ?? (r.difficultyValue != null ? String(r.difficultyValue) : '');
  const tag = [gr, diff].filter(Boolean).join(' ');
  return tag ? ` (${tag})` : '';
}

function buildStatusMarkdown(byAppRecords, availableFamilies, totals) {
  const lines = [
    '# Kohei Skill Redesign — Catalog Status & Family Map',
    '',
    `Auto-generated by \`node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs\`. Do not edit by hand.`,
    '',
    `- **Illustrated CoP skills:** \`${totals.ok}\` (\`${totals.done}\` covered = \`${totals.authored}\` authored + \`${totals.autoLinked}\` auto-linked · \`${totals.pendingUnique}\` pending unique + \`${totals.pendingAlias}\` future identical twins auto-covered) | **Unique Scripts:** \`${totals.uniqueScripts}\` | **Skipped:** \`${totals['skip-missing'] + totals['skip-shorthand']}\` (\`${totals['skip-missing']}\` missing, \`${totals['skip-shorthand']}\` shorthand-only)`,
    `- **Verified reusable families:** \`${availableFamilies.size}\` (\`*_v3.json\` & \`*_v2.json\` in \`skill-redesign/families/\`)`,
    '',
    '## Summary by Apparatus',
    '',
    '| App | Done (Auth+Link) | Pending Unique | Alias Twins | Total OK | Skipped |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
  ];

  const appKeys = [...byAppRecords.keys()].sort((a, b) => a.localeCompare(b));
  const familyStats = new Map([...availableFamilies].sort().map((f) => [f, { done: 0, pending: 0 }]));

  for (const app of appKeys) {
    const list = byAppRecords.get(app);
    const ok = list.filter((r) => r.refStatus === 'ok');
    const done = ok.filter((r) => r.done);
    const authored = done.filter((r) => !r.linkedTo);
    const autoLinked = done.filter((r) => r.linkedTo);
    const pendingUnique = ok.filter((r) => !r.done && !r.dedupAliasOf);
    const pendingAlias = ok.filter((r) => !r.done && r.dedupAliasOf);
    const skipped = list.length - ok.length;
    lines.push(`| **${app}** | ${done.length} (${authored.length}+${autoLinked.length}) | ${pendingUnique.length} | ${pendingAlias.length} | ${ok.length} | ${skipped} |`);
    for (const r of ok) {
      if (r.dedupAliasOf) continue;
      const fam = r.actualExtends ?? r.matchedFamily;
      if (fam && familyStats.has(fam)) {
        if (r.done) familyStats.get(fam).done += 1;
        else familyStats.get(fam).pending += 1;
      }
    }
  }

  lines.push(
    '',
    '## Verified Families (`skill-redesign/families/*_v{2,3}.json`)',
    '',
    '| Family ID | Done | Pending (matched) |',
    '| --- | ---: | ---: |',
  );
  for (const [fam, st] of familyStats.entries()) {
    lines.push(`| \`${fam}\` | ${st.done} | ${st.pending} |`);
  }

  for (const app of appKeys) {
    const ok = byAppRecords.get(app).filter((r) => r.refStatus === 'ok');
    const done = ok.filter((r) => r.done);
    const pending = ok.filter((r) => !r.done && !r.dedupAliasOf);

    lines.push('', `## ${app} (${done.length} done · ${pending.length} pending unique)`);

    lines.push('', `### ${app} Done (${done.length})`);
    if (done.length === 0) {
      lines.push('- *(none yet)*');
    } else {
      for (const r of done) {
        const famTag = r.linkedTo
          ? `auto-linked to \`${r.linkedTo}\``
          : (r.actualExtends ? `extends \`${r.actualExtends}\`` : 'custom');
        lines.push(`- \`${r.id}\` [${r.doneDir}] (${famTag}) — ${truncateName(r.nameEn)}`);
      }
    }

    lines.push('', `### ${app} Pending by Family / Archetype (${pending.length})`);
    const byGroup = new Map();
    for (const r of pending) {
      const key = r.matchedFamily ? `family: \`${r.matchedFamily}\`` : `custom: \`${r.archetype}\``;
      if (!byGroup.has(key)) byGroup.set(key, []);
      byGroup.get(key).push(r);
    }
    const sortedGroups = [...byGroup.entries()].sort(([a], [b]) => {
      const aFam = a.startsWith('family:') ? 0 : 1;
      const bFam = b.startsWith('family:') ? 0 : 1;
      return aFam !== bFam ? aFam - bFam : a.localeCompare(b);
    });
    for (const [groupLabel, items] of sortedGroups) {
      lines.push('', `#### ${groupLabel} (${items.length})`);
      for (const r of items) {
        const reuseTag = r.reuseHint ? ` [reuse: ${r.reuseHint}]` : '';
        lines.push(`- \`${r.id}\`${formatDiffTag(r)} — ${truncateName(r.nameEn)}${reuseTag}`);
      }
    }
  }

  return `${lines.join('\n')}\n`;
}

export function buildCatalogClusters({ apparatusFilter = null, writeFiles = true } = {}) {
  const catalogMap = loadCatalogMap(repoRoot);
  const availableFamilies = loadVerifiedFamilyIds();
  const completedSkills = loadCompletedSkills();
  const overlaps = loadOverlaps(redesignRoot);
  const aliasIds = new Set(overlaps.identical.map((p) => p.alias));
  const byApp = new Map();
  const totals = {
    total: 0,
    ok: 0,
    done: 0,
    authored: 0,
    autoLinked: 0,
    pending: 0,
    pendingUnique: 0,
    pendingAlias: 0,
    uniqueScripts: 0,
    'skip-missing': 0,
    'skip-shorthand': 0,
    tierA: 0,
    tierB: 0,
  };

  for (const entry of catalogMap.values()) {
    const app = String(entry.apparatus ?? '').toUpperCase();
    if (apparatusFilter && !apparatusFilter.has(app)) continue;

    const ref = classifyReference(entry, repoRoot);
    const cls = ref.refStatus === 'ok'
      ? classifySkillCluster(entry, availableFamilies)
      : { archetype: 'skipped', matchedFamily: null, tier: 'SKIP' };
    const completed = completedSkills.get(entry.id) ?? null;

    let linkedTo = null;
    let dedupAliasOf = null;
    let done = Boolean(completed);
    let doneDir = completed?.batchDir ?? null;
    let actualExtends = completed?.extends ?? null;

    if (!completed && ref.refStatus === 'ok') {
      const partner = getIdenticalPartner(entry.id, overlaps);
      if (partner) {
        const partnerDone = completedSkills.get(partner.partnerId);
        if (partnerDone) {
          done = true;
          linkedTo = partner.partnerId;
          doneDir = partnerDone.batchDir;
          actualExtends = partnerDone.extends ?? null;
        } else if (aliasIds.has(entry.id)) {
          dedupAliasOf = partner.partnerId;
        }
      }
    }

    let reuseHint = null;
    if (!done && !dedupAliasOf && ref.refStatus === 'ok') {
      const vsGroup = getVerySimilarGroup(entry.id, overlaps);
      if (vsGroup) {
        const donePartner = (vsGroup.done ?? []).find((id) => id !== entry.id && completedSkills.has(id));
        const fallbackMag = (vsGroup.mag ?? []).find((id) => id !== entry.id);
        const partnerRef = donePartner ?? fallbackMag ?? (vsGroup.wag ?? []).find((id) => id !== entry.id);
        if (partnerRef) {
          reuseHint = `${partnerRef} — ${vsGroup.diff}`;
        }
      }
    }

    const rec = {
      id: entry.id,
      discipline: entry.discipline,
      apparatus: app,
      elementGroup: entry.elementGroup ?? null,
      codeNumber: entry.codeNumber ?? null,
      difficultyLetter: entry.difficultyLetter ?? null,
      difficultyValue: entry.difficultyValue ?? null,
      nameEn: entry.nameEn,
      isDismount: Boolean(entry.isDismount),
      refStatus: ref.refStatus,
      origRel: ref.origRel,
      origBytes: ref.bytes,
      done,
      linkedTo,
      dedupAliasOf,
      reuseHint,
      doneDir,
      actualExtends,
      archetype: cls.archetype,
      matchedFamily: cls.matchedFamily,
      tier: cls.tier,
    };

    if (!byApp.has(app)) byApp.set(app, []);
    byApp.get(app).push(rec);

    totals.total += 1;
    totals[ref.refStatus] = (totals[ref.refStatus] ?? 0) + 1;
    if (ref.refStatus === 'ok') {
      if (rec.done) {
        totals.done += 1;
        if (rec.linkedTo) totals.autoLinked += 1;
        else totals.authored += 1;
      } else {
        totals.pending += 1;
        if (rec.dedupAliasOf) totals.pendingAlias += 1;
        else totals.pendingUnique += 1;
      }
    }
    if (cls.tier === 'A') totals.tierA += 1;
    if (cls.tier === 'B') totals.tierB += 1;
  }
  totals.uniqueScripts = totals.ok - totals.autoLinked - totals.pendingAlias;

  const perAppSummary = {};
  if (writeFiles) fs.mkdirSync(clustersDir, { recursive: true });

  for (const [app, list] of [...byApp.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    list.sort((a, b) => a.id.localeCompare(b.id));
    const archetypeCounts = {};
    const familyCounts = {};
    const statusCounts = {
      ok: 0,
      done: 0,
      pending: 0,
      'skip-missing': 0,
      'skip-shorthand': 0,
      tierA: 0,
      tierB: 0,
    };
    for (const r of list) {
      statusCounts[r.refStatus] = (statusCounts[r.refStatus] ?? 0) + 1;
      if (r.refStatus === 'ok') {
        if (r.done) statusCounts.done += 1;
        else statusCounts.pending += 1;
        if (r.matchedFamily) {
          familyCounts[r.matchedFamily] = (familyCounts[r.matchedFamily] ?? 0) + 1;
        }
      }
      if (r.tier === 'A') statusCounts.tierA += 1;
      if (r.tier === 'B') statusCounts.tierB += 1;
      archetypeCounts[r.archetype] = (archetypeCounts[r.archetype] ?? 0) + 1;
    }
    perAppSummary[app] = {
      total: list.length,
      ...statusCounts,
      families: familyCounts,
      archetypes: archetypeCounts,
    };
    if (writeFiles) {
      fs.writeFileSync(
        path.join(clustersDir, `${app}.json`),
        `${JSON.stringify({ apparatus: app, summary: perAppSummary[app], skills: list }, null, 2)}\n`,
        'utf8'
      );
    }
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    totals,
    verifiedFamilies: [...availableFamilies].sort(),
    apparatus: perAppSummary,
  };
  if (writeFiles) {
    fs.writeFileSync(path.join(clustersDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
    if (!apparatusFilter) {
      fs.writeFileSync(statusMdPath, buildStatusMarkdown(byApp, availableFamilies, totals), 'utf8');
    }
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
    console.log(
      `Clustered ${summary.totals.total} CoP skills: ok=${summary.totals.ok} (done=${summary.totals.done} [${summary.totals.authored} authored + ${summary.totals.autoLinked} auto-linked], uniqueScripts=${summary.totals.uniqueScripts}, pendingUnique=${summary.totals.pendingUnique}, pendingAlias=${summary.totals.pendingAlias}), skip-missing=${summary.totals['skip-missing']}, skip-shorthand=${summary.totals['skip-shorthand']}\n`
    );
    for (const [app, s] of Object.entries(summary.apparatus)) {
      console.log(
        `  ${app.padEnd(3)} total=${String(s.total).padStart(3)}  ok=${String(s.ok).padStart(3)}  done=${String(s.done).padStart(2)}  pend=${String(s.pending).padStart(3)}  A=${String(s.tierA).padStart(3)}  B=${String(s.tierB).padStart(3)}  miss=${String(s['skip-missing']).padStart(2)}  short=${String(s['skip-shorthand']).padStart(2)}`
      );
    }
    if (!apparatusFilter) {
      const kb = (fs.statSync(statusMdPath).size / 1000).toFixed(1);
      console.log(`\nWrote ${path.relative(repoRoot, statusMdPath)} (${kb} KB).`);
    }
  }
}
