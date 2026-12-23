import type {
  AppState,
  CoachGroup,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachSubgroupBlockDetail,
  PrepCategory,
  PrepPlan,
  PrepSet,
  SharedPlanBundle,
  SharedPlanCoach,
  SharedPlanDay,
  SharedPlanPlace,
  SharedPlanScope,
  WeekdayKey,
} from '../types';
import { SHARED_PLAN_FORMAT, SHARED_PLAN_VERSION } from '../types';
import { resolveEffectiveGroupDay } from './coachSchedule';
import { weekdayKeyOf } from './planning';

export const SAFE_PLAN_LINK_MAX_CHARS = 4000;

const TOKEN_PREFIX_DEFLATE = 'KP1:';
const TOKEN_PREFIX_RAW = 'KP1U:';
const MAX_DECOMPRESSED_BYTES = 2 * 1024 * 1024;
const VALID_WEEKDAYS = new Set<WeekdayKey>(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const VALID_DISCIPLINES = new Set(['MAG', 'WAG', 'BOTH']);
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]*$/;

function sanitizePrepSet(set: PrepSet): PrepSet {
  const {
    status: _status,
    achievedReps: _achievedReps,
    achievedHoldSeconds: _achievedHoldSeconds,
    actualWeightKg: _actualWeightKg,
    note: _note,
    ...clean
  } = set;
  return clean;
}

function sanitizePrepPlanForExport(plan: PrepPlan, exportId: string): PrepPlan {
  const { groupIds: _groupIds, ...rest } = plan;
  return {
    ...rest,
    id: exportId,
    items: plan.items.map((item) =>
      item.sets
        ? { ...item, sets: item.sets.map(sanitizePrepSet) }
        : { ...item },
    ),
  };
}

function collectSharedPlanContext(
  state: AppState,
  group: CoachGroup,
  sortedDates: string[],
): {
  days: SharedPlanDay[];
  places: SharedPlanPlace[];
  coaches: SharedPlanCoach[];
  prepCategories: PrepCategory[];
  prepPlans: PrepPlan[];
} {
  const placeMap = new Map(state.coachPlaces.map((p) => [p.id, p]));
  const coachMap = new Map(state.coachPeople.map((c) => [c.id, c]));
  const prepPlanMap = new Map(state.prepPlans.map((p) => [p.id, p]));
  const prepCategoryMap = new Map(state.prepCategories.map((c) => [c.id, c]));

  const usedPlaceIds = new Set<string>();
  const usedCoachIds = new Set<string>();
  const usedCategoryIds = new Set<string>();
  const usedPrepPlans = new Map<string, PrepPlan>();

  for (const cid of group.coachIds) {
    if (coachMap.has(cid)) usedCoachIds.add(cid);
  }

  const recordPrepPlan = (
    prepPlanId: string | undefined,
    inlinePrepPlan: PrepPlan | undefined,
  ): string | undefined => {
    const resolvedId = prepPlanId || inlinePrepPlan?.id;
    if (!resolvedId) return undefined;

    if (!usedPrepPlans.has(resolvedId)) {
      const source = prepPlanId
        ? (prepPlanMap.get(prepPlanId) ?? inlinePrepPlan)
        : inlinePrepPlan;
      if (source) {
        usedPrepPlans.set(resolvedId, sanitizePrepPlanForExport(source, resolvedId));
        if (source.categoryId) usedCategoryIds.add(source.categoryId);
      }
    }
    return resolvedId;
  };

  const exportLane = (lane: CoachSubgroupBlockDetail): CoachSubgroupBlockDetail => {
    if (lane.coachIdOverride && coachMap.has(lane.coachIdOverride)) {
      usedCoachIds.add(lane.coachIdOverride);
    }
    if (lane.kind === 'PREP' && lane.activity) {
      usedCategoryIds.add(lane.activity);
    }
    const { inlinePrepPlan, prepPlanId, ...rest } = lane;
    const exportedPlanId = recordPrepPlan(prepPlanId, inlinePrepPlan);
    return exportedPlanId !== undefined
      ? { ...rest, prepPlanId: exportedPlanId }
      : { ...rest };
  };

  const exportBlock = (
    block: CoachPlannedBlock,
    sessionHasPlace: boolean,
  ): CoachPlannedBlock => {
    if (block.placeId && placeMap.has(block.placeId)) {
      usedPlaceIds.add(block.placeId);
    } else if (!sessionHasPlace && group.defaultPlaceId && placeMap.has(group.defaultPlaceId)) {
      usedPlaceIds.add(group.defaultPlaceId);
    }
    if (block.coachIdOverride && coachMap.has(block.coachIdOverride)) {
      usedCoachIds.add(block.coachIdOverride);
    }
    if (block.kind === 'PREP' && block.activity) {
      usedCategoryIds.add(block.activity);
    }

    const { inlinePrepPlan, prepPlanId, bySubgroup, ...rest } = block;
    const exportedPlanId = recordPrepPlan(prepPlanId, inlinePrepPlan);
    const nextBySubgroup = bySubgroup
      ? Object.fromEntries(
          Object.entries(bySubgroup).map(([key, lane]) => [key, exportLane(lane)]),
        )
      : undefined;

    return {
      ...rest,
      ...(exportedPlanId !== undefined ? { prepPlanId: exportedPlanId } : {}),
      ...(nextBySubgroup !== undefined ? { bySubgroup: nextBySubgroup } : {}),
    };
  };

  const exportSession = (session: CoachPlannedSession): CoachPlannedSession => {
    const resolvedPlaceId =
      session.placeId && placeMap.has(session.placeId)
        ? session.placeId
        : !session.isRest && group.defaultPlaceId && placeMap.has(group.defaultPlaceId)
          ? group.defaultPlaceId
          : session.placeId;
    if (resolvedPlaceId && placeMap.has(resolvedPlaceId)) {
      usedPlaceIds.add(resolvedPlaceId);
    }
    const sessionHasPlace = Boolean(resolvedPlaceId && placeMap.has(resolvedPlaceId));

    return {
      ...session,
      ...(resolvedPlaceId !== undefined ? { placeId: resolvedPlaceId } : {}),
      blocks: session.blocks.map((block) => exportBlock(block, sessionHasPlace)),
    };
  };

  const days: SharedPlanDay[] = sortedDates.map((date) => {
    const resolved = resolveEffectiveGroupDay(state, group, date);
    return {
      weekday: weekdayKeyOf(date),
      sourceDate: date,
      isRest: resolved.isRest,
      sessions: resolved.isRest ? [] : resolved.sessions.map(exportSession),
    };
  });

  const places: SharedPlanPlace[] = [];
  for (const id of usedPlaceIds) {
    const place = placeMap.get(id);
    if (!place) continue;
    places.push({
      id: place.id,
      name: place.name,
      ...(place.tone !== undefined ? { tone: place.tone } : {}),
    });
  }

  const coaches: SharedPlanCoach[] = [];
  for (const id of usedCoachIds) {
    const coach = coachMap.get(id);
    if (!coach) continue;
    coaches.push({
      id: coach.id,
      name: coach.name,
      initials: coach.initials,
      role: coach.role,
      tone: coach.tone,
    });
  }

  const prepCategories: PrepCategory[] = [];
  for (const id of usedCategoryIds) {
    const cat = prepCategoryMap.get(id);
    if (cat && !cat.isBuiltin) {
      prepCategories.push({ ...cat });
    }
  }

  return {
    days,
    places,
    coaches,
    prepCategories,
    prepPlans: Array.from(usedPrepPlans.values()),
  };
}

export function buildCoachSharedPlanBundle(
  state: AppState,
  group: CoachGroup,
  options: { scope: SharedPlanScope; weekStart: string; dates: string[] },
): SharedPlanBundle {
  const sortedDates = Array.from(new Set(options.dates)).sort((a, b) => a.localeCompare(b));
  const collected = collectSharedPlanContext(state, group, sortedDates);

  return {
    format: SHARED_PLAN_FORMAT,
    version: SHARED_PLAN_VERSION,
    kind: 'COACH_PLAN',
    exportedAt: new Date().toISOString(),
    scope: options.scope,
    sourceWeekStart: options.weekStart,
    group: {
      name: group.name,
      discipline: group.discipline,
      tone: group.tone,
      startTime: group.startTime,
      endTime: group.endTime,
      subgroups: group.subgroups.map((s) => ({
        id: s.id,
        name: s.name,
        short: s.short,
      })),
    },
    ...collected,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  if (!BASE64URL_PATTERN.test(b64url)) {
    throw new Error('Invalid base64url characters in shared plan token.');
  }
  const padded = b64url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('Malformed base64url payload in shared plan token.');
  }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Shared plan payload exceeds the maximum allowed size.');
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function compressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  const readPromise = readStreamWithLimit(cs.readable, MAX_DECOMPRESSED_BYTES);
  const writePromise = (async () => {
    await writer.write(new Uint8Array(bytes));
    await writer.close();
  })();
  const [compressed] = await Promise.all([readPromise, writePromise]);
  return compressed;
}

async function decompressDeflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('This device cannot decompress shared plan links.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const readPromise = readStreamWithLimit(ds.readable, MAX_DECOMPRESSED_BYTES);
  const writePromise = (async () => {
    await writer.write(new Uint8Array(bytes));
    await writer.close();
  })();
  const [decompressed] = await Promise.all([readPromise, writePromise]);
  return decompressed;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateSharedPlanBundle(value: unknown): SharedPlanBundle {
  if (!isPlainObject(value)) {
    throw new Error('Shared plan payload must be a JSON object.');
  }
  if (value.format !== SHARED_PLAN_FORMAT) {
    throw new Error('Unsupported shared plan format.');
  }
  if (value.version !== SHARED_PLAN_VERSION) {
    throw new Error('Unsupported shared plan version.');
  }
  if (value.kind !== 'COACH_PLAN') {
    throw new Error('Unsupported shared plan kind.');
  }

  const group = value.group;
  if (
    !isPlainObject(group) ||
    typeof group.name !== 'string' ||
    group.name.trim().length === 0 ||
    typeof group.discipline !== 'string' ||
    !VALID_DISCIPLINES.has(group.discipline) ||
    typeof group.startTime !== 'string' ||
    typeof group.endTime !== 'string' ||
    !Array.isArray(group.subgroups)
  ) {
    throw new Error('Shared plan group metadata is invalid.');
  }

  if (!Array.isArray(value.days)) {
    throw new Error('Shared plan days list is invalid.');
  }
  for (const day of value.days) {
    if (
      !isPlainObject(day) ||
      typeof day.weekday !== 'string' ||
      !VALID_WEEKDAYS.has(day.weekday as WeekdayKey) ||
      typeof day.isRest !== 'boolean' ||
      !Array.isArray(day.sessions)
    ) {
      throw new Error('Shared plan contains an invalid day entry.');
    }
  }

  if (
    !Array.isArray(value.places) ||
    !Array.isArray(value.coaches) ||
    !Array.isArray(value.prepCategories) ||
    !Array.isArray(value.prepPlans)
  ) {
    throw new Error('Shared plan referenced collections are invalid.');
  }

  return value as unknown as SharedPlanBundle;
}

function parseJsonBundle(jsonText: string): SharedPlanBundle {
  if (jsonText.length > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Shared plan payload exceeds the maximum allowed size.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Shared plan JSON could not be parsed.');
  }
  return validateSharedPlanBundle(parsed);
}

export async function encodeSharedPlanToken(bundle: SharedPlanBundle): Promise<string> {
  const json = JSON.stringify(bundle);
  const utf8 = new TextEncoder().encode(json);
  if (utf8.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Shared plan payload exceeds the maximum allowed size.');
  }

  if (typeof CompressionStream === 'function') {
    try {
      const compressed = await compressDeflateRaw(utf8);
      return `${TOKEN_PREFIX_DEFLATE}${bytesToBase64Url(compressed)}`;
    } catch {
      // Fall back to uncompressed encoding when CompressionStream fails at runtime.
    }
  }
  return `${TOKEN_PREFIX_RAW}${bytesToBase64Url(utf8)}`;
}

export async function decodeSharedPlanToken(token: string): Promise<SharedPlanBundle> {
  const trimmed = token.trim();
  let utf8: Uint8Array;

  if (trimmed.startsWith(TOKEN_PREFIX_DEFLATE)) {
    const raw = base64UrlToBytes(trimmed.slice(TOKEN_PREFIX_DEFLATE.length));
    if (raw.byteLength === 0) {
      throw new Error('Shared plan token payload is empty.');
    }
    try {
      utf8 = await decompressDeflateRaw(raw);
    } catch (err) {
      if (err instanceof Error && err.message.includes('maximum allowed size')) {
        throw err;
      }
      throw new Error('Shared plan token could not be decompressed.');
    }
  } else if (trimmed.startsWith(TOKEN_PREFIX_RAW)) {
    const raw = base64UrlToBytes(trimmed.slice(TOKEN_PREFIX_RAW.length));
    if (raw.byteLength === 0) {
      throw new Error('Shared plan token payload is empty.');
    }
    if (raw.byteLength > MAX_DECOMPRESSED_BYTES) {
      throw new Error('Shared plan payload exceeds the maximum allowed size.');
    }
    utf8 = raw;
  } else {
    throw new Error('Invalid shared plan token prefix.');
  }

  if (utf8.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Shared plan payload exceeds the maximum allowed size.');
  }

  const json = new TextDecoder().decode(utf8);
  return parseJsonBundle(json);
}

export function buildSharePlanLink(token: string): string {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin, pathname } = window.location;
    const isHttp = protocol === 'http:' || protocol === 'https:';
    const isLocal =
      hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0';
    if (isHttp && !isLocal) {
      return `${origin}${pathname}#plan=${token}`;
    }
  }
  return `kohei://plan?p=${token}`;
}

export function isShareLinkTooLarge(link: string): boolean {
  return link.length > SAFE_PLAN_LINK_MAX_CHARS;
}

export function serializeSharedPlanJson(bundle: SharedPlanBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function sharedPlanFilename(bundle: SharedPlanBundle): string {
  const slug =
    bundle.group.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'group';
  const dateStamp =
    bundle.days[0]?.sourceDate ||
    bundle.sourceWeekStart ||
    bundle.exportedAt.slice(0, 10);
  return `kohei-plan-${slug}-${dateStamp}.kohei-plan.json`;
}

function normalizeExtractedToken(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (trimmed.includes('%')) {
    try {
      return decodeURIComponent(trimmed);
    } catch {
      return trimmed.replace(/%3A/gi, ':');
    }
  }
  return trimmed;
}

function extractSharedPlanToken(text: string): string | null {
  const paramPatterns = [
    /kohei:\/\/plan\?p=([A-Za-z0-9_%:-]+)/i,
    /kohei:\/\/plan#([A-Za-z0-9_%:-]+)/i,
    /#plan=([A-Za-z0-9_%:-]+)/i,
    /[?&]plan=([A-Za-z0-9_%:-]+)/i,
  ];
  for (const pattern of paramPatterns) {
    const match = pattern.exec(text);
    if (match?.[1]) {
      return normalizeExtractedToken(match[1]);
    }
  }

  const embeddedMatch = /(KP1U?(?::|%3A)[A-Za-z0-9_-]+)/i.exec(text);
  if (embeddedMatch?.[1]) {
    return normalizeExtractedToken(embeddedMatch[1]);
  }
  return null;
}

export async function parseSharedPlanInput(raw: string): Promise<SharedPlanBundle> {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Shared plan input is empty.');
  }
  if (trimmed.length > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Shared plan payload exceeds the maximum allowed size.');
  }
  if (trimmed.startsWith('{')) {
    return parseJsonBundle(trimmed);
  }
  const token = extractSharedPlanToken(trimmed);
  if (!token) {
    throw new Error('No valid Kohei shared plan link or file was found.');
  }
  return decodeSharedPlanToken(token);
}
