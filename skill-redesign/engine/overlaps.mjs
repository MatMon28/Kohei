/**
 * Kohei Skill Redesign — MAG/WAG Overlap & Alias Synthesis Helper
 * Pure ESM (works in Node CLI and browser).
 *
 * Maps identical MAG/WAG skill pairs from `skill-redesign/skill-overlaps.json`
 * so one canonical JSON spec synthesizes both male and female SVGs in memory
 * (including automatic HB <-> UB bar-rig adaptation) with zero duplicate files.
 */

import fs from 'node:fs';
import path from 'node:path';

function deepClone(obj) {
  return obj == null ? obj : JSON.parse(JSON.stringify(obj));
}

function emptyOverlaps() {
  return {
    raw: null,
    identical: [],
    verySimilar: [],
    identicalById: new Map(),
    verySimilarById: new Map(),
  };
}

/**
 * Load `skill-redesign/skill-overlaps.json` and build fast lookup maps.
 * Gracefully returns empty maps if the file is missing or unreadable.
 */
export function loadOverlaps(redesignRoot) {
  const fp = path.join(redesignRoot, 'skill-overlaps.json');
  if (!fs.existsSync(fp)) return emptyOverlaps();

  try {
    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const identical = Array.isArray(raw.identical) ? raw.identical : [];
    const verySimilar = Array.isArray(raw.verySimilar) ? raw.verySimilar : [];
    const identicalById = new Map();
    const verySimilarById = new Map();

    for (const pair of identical) {
      if (!pair?.primary || !pair?.alias) continue;
      identicalById.set(pair.primary, {
        partnerId: pair.alias,
        appPair: pair.appPair ?? null,
        rigAdapt: pair.rigAdapt ?? null,
        role: 'primary',
      });
      identicalById.set(pair.alias, {
        partnerId: pair.primary,
        appPair: pair.appPair ?? null,
        rigAdapt: pair.rigAdapt ?? null,
        role: 'alias',
      });
    }

    for (const group of verySimilar) {
      if (!group?.id) continue;
      const allIds = [...(group.mag ?? []), ...(group.wag ?? [])];
      for (const id of allIds) {
        if (!verySimilarById.has(id)) verySimilarById.set(id, group);
      }
    }

    return { raw, identical, verySimilar, identicalById, verySimilarById };
  } catch {
    return emptyOverlaps();
  }
}

/** Return `{ partnerId, appPair, rigAdapt }` for an identical MAG/WAG partner, or `null`. */
export function getIdenticalPartner(id, overlaps) {
  const hit = overlaps?.identicalById?.get(id);
  if (!hit) return null;
  return {
    partnerId: hit.partnerId,
    appPair: hit.appPair,
    rigAdapt: hit.rigAdapt,
  };
}

/** Return matching `verySimilar` group for `id`, or `null`. */
export function getVerySimilarGroup(id, overlaps) {
  return overlaps?.verySimilarById?.get(id) ?? null;
}

/** Adapt an apparatus `rig` object when converting between HB and UB. */
export function adaptRigForApparatus(rig, fromApp, toApp) {
  if (!rig || fromApp === toApp) return rig;

  if (fromApp === 'HB' && toApp === 'UB') {
    const out = deepClone(rig);
    out.type = 'UB';
    out.layout = 'single-bar-sequence';
    out.showLowBarContext = true;
    out.highBarY = rig.barY ?? rig.highBarY ?? 2.35;
    out.lowBarY = 1.66;
    out.lowBarOffsetX = rig.lowBarOffsetX ?? -0.82;
    return out;
  }

  if (fromApp === 'UB' && toApp === 'HB') {
    const out = deepClone(rig);
    out.type = 'HB';
    out.layout = rig.layout ?? 'single-bar-sequence';
    out.barY = rig.highBarY ?? rig.barY ?? 2.48;
    delete out.showLowBarContext;
    delete out.lowBarY;
    delete out.lowBarOffsetX;
    delete out.lowBarStations;
    delete out.lowBarX;
    return out;
  }

  return rig;
}

/**
 * Synthesize an in-memory alias skill spec from a canonical `sourceRaw` spec
 * and the partner's CoP catalog entry (`public/data/cop-{mag,wag}-2025.json`).
 */
export function synthesizeAliasSpec(sourceRaw, partnerCatalogEntry, rigAdapt = null) {
  const alias = deepClone(sourceRaw);
  const fromApp = String(sourceRaw.apparatus ?? '').toUpperCase();
  const toApp = String(partnerCatalogEntry.apparatus ?? fromApp).toUpperCase();

  alias.id = partnerCatalogEntry.id;
  alias.discipline = partnerCatalogEntry.discipline;
  alias.apparatus = toApp;
  alias.nameEn = partnerCatalogEntry.nameEn ?? sourceRaw.nameEn;
  alias.originalRef = partnerCatalogEntry.skillImagePath
    ? (partnerCatalogEntry.skillImagePath.startsWith('./')
        ? `public/${partnerCatalogEntry.skillImagePath.slice(2)}`
        : partnerCatalogEntry.skillImagePath)
    : sourceRaw.originalRef;
  alias._aliasOf = sourceRaw.id;

  if (fromApp !== toApp || rigAdapt) {
    if (alias.rig) {
      alias.rig = adaptRigForApparatus(alias.rig, fromApp, toApp);
    }
    if (Array.isArray(alias.rows)) {
      alias.rows = alias.rows.map((row) => (
        row?.rig ? { ...row, rig: adaptRigForApparatus(row.rig, fromApp, toApp) } : row
      ));
    }
  }

  return alias;
}
