const SAFE_LOCAL_MEDIA_PATH_RE = /^\.\/cop-media\/[a-zA-Z0-9._/-]+\.svg$/;

/**
 * Restricts dynamic skill SVG paths to safe relative local `./cop-media/*.svg` paths,
 * rejecting path traversal, dot-segments, external URLs, data URIs, quotes, parentheses, and whitespace.
 */
export function sanitizeLocalMediaPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.includes('..') || raw.includes('//') || raw.includes('/.')) return null;
  return SAFE_LOCAL_MEDIA_PATH_RE.test(raw) ? raw : null;
}
