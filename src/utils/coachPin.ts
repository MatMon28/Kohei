import { clearPinLockout, PIN_LOCKOUT_KEY, readPinLockoutRaw, writePinLockoutRaw } from '../storage/focusSession';
import type { CoachGroupModeSettings } from '../types';

export { clearPinLockout, PIN_LOCKOUT_KEY };

const PIN_RE = /^\d{4}$/;
const SECRET_HASH_RE = /^v1:[0-9a-f]{32}:[0-9a-f]{64}$/;
const HASH_ITERATIONS = 2000;

/** Free attempts before retry cooldown kicks in. */
const PIN_MAX_FREE_ATTEMPTS = 4;
const RECOVERY_MAX_FREE_ATTEMPTS = 2;

/** Progressive cooldown ladder (in ms) after free attempts are exhausted. */
const PIN_COOLDOWN_LADDER_MS = [30_000, 60_000, 180_000, 300_000] as const;
const RECOVERY_COOLDOWN_LADDER_MS = [30_000, 60_000, 180_000] as const;
const MAX_COOLDOWN_MS = 300_000;

export interface PinLockoutState {
  pinFailures: number;
  pinLockedUntil?: number;
  recoveryFailures: number;
  recoveryLockedUntil?: number;
}

const EMPTY_LOCKOUT: PinLockoutState = {
  pinFailures: 0,
  recoveryFailures: 0,
};

// ---- Pure-JS FIPS 180-4 SHA-256 (synchronous, works on HTTP LAN, WebView, and jsdom) ----

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const utf8Encoder = new TextEncoder();

function rotr(value: number, shift: number): number {
  return (value >>> shift) | (value << (32 - shift));
}

function sha256Bytes(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function sha256Hex(message: string): string {
  return bytesToHex(sha256Bytes(utf8Encoder.encode(message)));
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function stretchHash(domain: string, saltHex: string, secret: string): string {
  const saltBytes = utf8Encoder.encode(saltHex);
  let digest = sha256Bytes(utf8Encoder.encode(`${domain}:${saltHex}:${secret}`));
  const buf = new Uint8Array(digest.length + saltBytes.length);
  buf.set(saltBytes, digest.length);
  for (let i = 1; i < HASH_ITERATIONS; i += 1) {
    buf.set(digest, 0);
    digest = sha256Bytes(buf);
  }
  return bytesToHex(digest);
}

function createSaltedHash(domain: string, secret: string, saltHex?: string): string {
  const salt = saltHex && /^[0-9a-f]{32}$/.test(saltHex) ? saltHex : generateSaltHex();
  const digest = stretchHash(domain, salt, secret);
  return `v1:${salt}:${digest}`;
}

function verifySaltedHash(domain: string, secret: string, storedHash: string): boolean {
  if (!SECRET_HASH_RE.test(storedHash)) return false;
  const parts = storedHash.split(':');
  const salt = parts[1];
  const expectedDigest = parts[2];
  const actualDigest = stretchHash(domain, salt, secret);
  return timingSafeEqual(actualDigest, expectedDigest);
}

// ---- PIN & Recovery Question Helpers ----

export function isValidCoachPin(pin: string): boolean {
  return PIN_RE.test(pin);
}

export function isValidCoachSecretHash(hash: string): boolean {
  return SECRET_HASH_RE.test(hash);
}

/**
 * Normalizes recovery answers so capitalization, accents, and extra whitespace never lock out a coach.
 */
export function normalizeRecoveryAnswer(raw: string): string {
  return raw
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function hashCoachPin(pin: string, saltHex?: string): string {
  return createSaltedHash('kohei-pin-v1', pin, saltHex);
}

export function hashRecoveryAnswer(answer: string, saltHex?: string): string {
  return createSaltedHash('kohei-recovery-v1', normalizeRecoveryAnswer(answer), saltHex);
}

export function hasCoachPin(settings?: Partial<CoachGroupModeSettings>): boolean {
  if (!settings) return false;
  if (typeof settings.pinHash === 'string' && SECRET_HASH_RE.test(settings.pinHash)) return true;
  return typeof settings.pin === 'string' && PIN_RE.test(settings.pin);
}

export function hasCoachRecovery(settings?: Partial<CoachGroupModeSettings>): boolean {
  if (!settings) return false;
  return Boolean(
    typeof settings.recoveryQuestion === 'string' &&
      settings.recoveryQuestion.trim().length > 0 &&
      typeof settings.recoveryAnswerHash === 'string' &&
      SECRET_HASH_RE.test(settings.recoveryAnswerHash),
  );
}

export function verifyCoachPin(input: string, settings?: Partial<CoachGroupModeSettings>): boolean {
  if (!settings || !PIN_RE.test(input)) return false;
  if (typeof settings.pinHash === 'string' && SECRET_HASH_RE.test(settings.pinHash)) {
    return verifySaltedHash('kohei-pin-v1', input, settings.pinHash);
  }
  if (typeof settings.pin === 'string' && PIN_RE.test(settings.pin)) {
    return timingSafeEqual(input, settings.pin);
  }
  return false;
}

export function verifyRecoveryAnswer(input: string, settings?: Partial<CoachGroupModeSettings>): boolean {
  if (!settings || !hasCoachRecovery(settings)) return false;
  const normalized = normalizeRecoveryAnswer(input);
  if (!normalized) return false;
  return verifySaltedHash('kohei-recovery-v1', normalized, settings.recoveryAnswerHash!);
}

/**
 * Strips PIN and recovery secrets from `CoachGroupModeSettings` before writing JSON backups
 * or comparing backup settings diffs so credentials never leave the device.
 */
export function stripCoachPinSecrets(
  groupMode?: CoachGroupModeSettings,
): CoachGroupModeSettings | undefined {
  if (!groupMode) return undefined;
  const {
    pin: _pin,
    pinHash: _pinHash,
    recoveryQuestion: _rq,
    recoveryAnswerHash: _rah,
    ...rest
  } = groupMode;
  return rest;
}

// ---- Persistent Retry Cooldowns ----

function sanitizeLockout(raw: Partial<PinLockoutState> | null | undefined, now: number): PinLockoutState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_LOCKOUT };
  const pinFailures =
    typeof raw.pinFailures === 'number' && Number.isFinite(raw.pinFailures) && raw.pinFailures > 0
      ? Math.min(100, Math.floor(raw.pinFailures))
      : 0;
  const recoveryFailures =
    typeof raw.recoveryFailures === 'number' && Number.isFinite(raw.recoveryFailures) && raw.recoveryFailures > 0
      ? Math.min(100, Math.floor(raw.recoveryFailures))
      : 0;
  const maxUntil = now + MAX_COOLDOWN_MS;
  const pinLockedUntil =
    typeof raw.pinLockedUntil === 'number' && Number.isFinite(raw.pinLockedUntil) && raw.pinLockedUntil > now
      ? Math.min(raw.pinLockedUntil, maxUntil)
      : undefined;
  const recoveryLockedUntil =
    typeof raw.recoveryLockedUntil === 'number' &&
    Number.isFinite(raw.recoveryLockedUntil) &&
    raw.recoveryLockedUntil > now
      ? Math.min(raw.recoveryLockedUntil, maxUntil)
      : undefined;

  return {
    pinFailures,
    ...(pinLockedUntil ? { pinLockedUntil } : {}),
    recoveryFailures,
    ...(recoveryLockedUntil ? { recoveryLockedUntil } : {}),
  };
}

export function readPinLockout(now: number = Date.now()): PinLockoutState {
  try {
    const raw = readPinLockoutRaw();
    if (!raw) return { ...EMPTY_LOCKOUT };
    return sanitizeLockout(JSON.parse(raw) as Partial<PinLockoutState>, now);
  } catch {
    return { ...EMPTY_LOCKOUT };
  }
}

function writePinLockout(state: PinLockoutState): void {
  if (
    state.pinFailures === 0 &&
    state.recoveryFailures === 0 &&
    !state.pinLockedUntil &&
    !state.recoveryLockedUntil
  ) {
    writePinLockoutRaw(null);
    return;
  }
  writePinLockoutRaw(JSON.stringify(state));
}

export function recordFailedPinAttempt(now: number = Date.now()): {
  state: PinLockoutState;
  cooldownMs: number;
  attemptsUntilCooldown: number;
} {
  const prev = readPinLockout(now);
  const nextFailures = prev.pinFailures + 1;
  let cooldownMs = 0;
  let pinLockedUntil: number | undefined;
  if (nextFailures > PIN_MAX_FREE_ATTEMPTS) {
    const ladderIdx = Math.min(
      nextFailures - PIN_MAX_FREE_ATTEMPTS - 1,
      PIN_COOLDOWN_LADDER_MS.length - 1,
    );
    cooldownMs = PIN_COOLDOWN_LADDER_MS[ladderIdx];
    pinLockedUntil = now + cooldownMs;
  }
  const next: PinLockoutState = {
    ...prev,
    pinFailures: nextFailures,
    ...(pinLockedUntil ? { pinLockedUntil } : { pinLockedUntil: undefined }),
  };
  writePinLockout(next);
  return {
    state: next,
    cooldownMs,
    attemptsUntilCooldown: Math.max(0, PIN_MAX_FREE_ATTEMPTS - nextFailures),
  };
}

export function recordFailedRecoveryAttempt(now: number = Date.now()): {
  state: PinLockoutState;
  cooldownMs: number;
  attemptsUntilCooldown: number;
} {
  const prev = readPinLockout(now);
  const nextFailures = prev.recoveryFailures + 1;
  let cooldownMs = 0;
  let recoveryLockedUntil: number | undefined;
  if (nextFailures > RECOVERY_MAX_FREE_ATTEMPTS) {
    const ladderIdx = Math.min(
      nextFailures - RECOVERY_MAX_FREE_ATTEMPTS - 1,
      RECOVERY_COOLDOWN_LADDER_MS.length - 1,
    );
    cooldownMs = RECOVERY_COOLDOWN_LADDER_MS[ladderIdx];
    recoveryLockedUntil = now + cooldownMs;
  }
  const next: PinLockoutState = {
    ...prev,
    recoveryFailures: nextFailures,
    ...(recoveryLockedUntil ? { recoveryLockedUntil } : { recoveryLockedUntil: undefined }),
  };
  writePinLockout(next);
  return {
    state: next,
    cooldownMs,
    attemptsUntilCooldown: Math.max(0, RECOVERY_MAX_FREE_ATTEMPTS - nextFailures),
  };
}

export function getRemainingCooldownMs(lockedUntil?: number, now: number = Date.now()): number {
  if (!lockedUntil || !Number.isFinite(lockedUntil)) return 0;
  return Math.max(0, Math.min(lockedUntil - now, MAX_COOLDOWN_MS));
}

export function formatCooldownDuration(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return sec === 0 ? `${min}m` : `${min}m ${sec}s`;
}
