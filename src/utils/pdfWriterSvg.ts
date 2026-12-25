import { fmt } from './pdfWriterText';

/**
 * SVG path `d` parser and elliptical-arc-to-cubic converter producing PDF path operators
 * for `PdfPage.drawSvgPath`.
 */

class SvgPathCursor {
  private pos = 0;
  private readonly len: number;

  constructor(private readonly src: string) {
    this.len = src.length;
  }

  private skipSep(): void {
    while (this.pos < this.len) {
      const ch = this.src.charCodeAt(this.pos);
      if (ch === 32 || ch === 9 || ch === 10 || ch === 13 || ch === 44) {
        this.pos += 1;
      } else {
        break;
      }
    }
  }

  readCommand(): string | null {
    this.skipSep();
    if (this.pos >= this.len) return null;
    const ch = this.src[this.pos];
    if (/[MmLlHhVvCcSsQqAaZz]/.test(ch)) {
      this.pos += 1;
      return ch;
    }
    return null;
  }

  hasNumber(): boolean {
    this.skipSep();
    if (this.pos >= this.len) return false;
    const ch = this.src[this.pos];
    return (ch >= '0' && ch <= '9') || ch === '+' || ch === '-' || ch === '.';
  }

  readNumber(): number | null {
    this.skipSep();
    const start = this.pos;
    if (this.pos < this.len && (this.src[this.pos] === '+' || this.src[this.pos] === '-')) {
      this.pos += 1;
    }
    let hasDigits = false;
    while (this.pos < this.len && this.src[this.pos] >= '0' && this.src[this.pos] <= '9') {
      hasDigits = true;
      this.pos += 1;
    }
    if (this.pos < this.len && this.src[this.pos] === '.') {
      this.pos += 1;
      while (this.pos < this.len && this.src[this.pos] >= '0' && this.src[this.pos] <= '9') {
        hasDigits = true;
        this.pos += 1;
      }
    }
    if (!hasDigits) {
      this.pos = start;
      return null;
    }
    if (this.pos < this.len && (this.src[this.pos] === 'e' || this.src[this.pos] === 'E')) {
      const expStart = this.pos;
      this.pos += 1;
      if (this.pos < this.len && (this.src[this.pos] === '+' || this.src[this.pos] === '-')) {
        this.pos += 1;
      }
      let hasExpDigits = false;
      while (this.pos < this.len && this.src[this.pos] >= '0' && this.src[this.pos] <= '9') {
        hasExpDigits = true;
        this.pos += 1;
      }
      if (!hasExpDigits) this.pos = expStart;
    }
    const val = Number(this.src.slice(start, this.pos));
    return Number.isFinite(val) ? val : null;
  }

  readFlag(): 0 | 1 | null {
    this.skipSep();
    if (this.pos >= this.len) return null;
    const ch = this.src[this.pos];
    if (ch === '0' || ch === '1') {
      this.pos += 1;
      return ch === '1' ? 1 : 0;
    }
    return null;
  }
}

interface CubicSegment {
  cp1x: number;
  cp1y: number;
  cp2x: number;
  cp2y: number;
  x: number;
  y: number;
}

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const dot = ux * vx + uy * vy;
  const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
  if (len === 0) return 0;
  const clamped = Math.max(-1, Math.min(1, dot / len));
  const angle = Math.acos(clamped);
  return ux * vy - uy * vx < 0 ? -angle : angle;
}

function arcToCubics(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  xAxisRotationDeg: number,
  largeArcFlag: 0 | 1,
  sweepFlag: 0 | 1,
  x2: number,
  y2: number,
): CubicSegment[] | null {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return null; // caller draws straight line

  const phi = (xAxisRotationDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cosPhi * dx + sinPhi * dy;
  const y1p = -sinPhi * dx + cosPhi * dy;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;
  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const scale = Math.sqrt(lambda);
    rx *= scale;
    ry *= scale;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq;
  const sign = largeArcFlag === sweepFlag ? -1 : 1;
  const coef = den === 0 ? 0 : sign * Math.sqrt(num / den);

  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;

  const theta1 = vectorAngle(1, 0, ux, uy);
  let dTheta = vectorAngle(ux, uy, vx, vy);
  if (sweepFlag === 0 && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweepFlag === 1 && dTheta < 0) dTheta += Math.PI * 2;

  const segments = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
  const dt = dTheta / segments;
  const alpha = (4 / 3) * Math.tan(dt / 4);
  const out: CubicSegment[] = [];

  const mapPoint = (px: number, py: number): [number, number] => [
    cx + cosPhi * (rx * px) - sinPhi * (ry * py),
    cy + sinPhi * (rx * px) + cosPhi * (ry * py),
  ];

  for (let i = 0; i < segments; i += 1) {
    const a1 = theta1 + i * dt;
    const a2 = a1 + dt;
    const cos1 = Math.cos(a1);
    const sin1 = Math.sin(a1);
    const cos2 = Math.cos(a2);
    const sin2 = Math.sin(a2);
    const [cp1x, cp1y] = mapPoint(cos1 - alpha * sin1, sin1 + alpha * cos1);
    const [cp2x, cp2y] = mapPoint(cos2 + alpha * sin2, sin2 - alpha * cos2);
    const [ex, ey] = mapPoint(cos2, sin2);
    out.push({ cp1x, cp1y, cp2x, cp2y, x: ex, y: ey });
  }
  return out;
}

export function buildSvgPathOps(
  d: string,
  viewBox: readonly [number, number, number, number],
  target: { x: number; y: number; w: number; h: number },
  pdfY: (y: number) => number,
): string[] {
  const [vbX, vbY, vbW, vbH] = viewBox;
  if (vbW === 0 || vbH === 0) return [];

  const pt = (vx: number, vy: number): string => {
    const tx = target.x + ((vx - vbX) / vbW) * target.w;
    const ty = pdfY(target.y + ((vy - vbY) / vbH) * target.h);
    return `${fmt(tx)} ${fmt(ty)}`;
  };

  const cursor = new SvgPathCursor(d);
  const pathOps: string[] = [];
  let cmd = '';
  let prevCmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCpX = 0;
  let lastCpY = 0;

  while (true) {
    const nextCmd = cursor.readCommand();
    if (nextCmd !== null) {
      cmd = nextCmd;
    } else if (!cursor.hasNumber() || cmd === '' || cmd === 'Z' || cmd === 'z') {
      break;
    }

    if (cmd === 'Z' || cmd === 'z') {
      pathOps.push('h');
      cx = sx;
      cy = sy;
      prevCmd = cmd;
      cmd = '';
      continue;
    }

    const rel = cmd >= 'a' && cmd <= 'z';
    const upper = cmd.toUpperCase();

    if (upper === 'M') {
      const x = cursor.readNumber();
      const y = cursor.readNumber();
      if (x === null || y === null) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      sx = cx;
      sy = cy;
      pathOps.push(`${pt(cx, cy)} m`);
      prevCmd = cmd;
      cmd = rel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = cursor.readNumber();
      const y = cursor.readNumber();
      if (x === null || y === null) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pathOps.push(`${pt(cx, cy)} l`);
      prevCmd = cmd;
    } else if (upper === 'H') {
      const x = cursor.readNumber();
      if (x === null) break;
      cx = rel ? cx + x : x;
      pathOps.push(`${pt(cx, cy)} l`);
      prevCmd = cmd;
    } else if (upper === 'V') {
      const y = cursor.readNumber();
      if (y === null) break;
      cy = rel ? cy + y : y;
      pathOps.push(`${pt(cx, cy)} l`);
      prevCmd = cmd;
    } else if (upper === 'C') {
      const x1 = cursor.readNumber();
      const y1 = cursor.readNumber();
      const x2 = cursor.readNumber();
      const y2 = cursor.readNumber();
      const x = cursor.readNumber();
      const y = cursor.readNumber();
      if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) break;
      const ax1 = rel ? cx + x1 : x1;
      const ay1 = rel ? cy + y1 : y1;
      const ax2 = rel ? cx + x2 : x2;
      const ay2 = rel ? cy + y2 : y2;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pathOps.push(`${pt(ax1, ay1)} ${pt(ax2, ay2)} ${pt(cx, cy)} c`);
      lastCpX = ax2;
      lastCpY = ay2;
      prevCmd = cmd;
    } else if (upper === 'S') {
      const x2 = cursor.readNumber();
      const y2 = cursor.readNumber();
      const x = cursor.readNumber();
      const y = cursor.readNumber();
      if (x2 === null || y2 === null || x === null || y === null) break;
      const prevU = prevCmd.toUpperCase();
      const ax1 = prevU === 'C' || prevU === 'S' ? 2 * cx - lastCpX : cx;
      const ay1 = prevU === 'C' || prevU === 'S' ? 2 * cy - lastCpY : cy;
      const ax2 = rel ? cx + x2 : x2;
      const ay2 = rel ? cy + y2 : y2;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pathOps.push(`${pt(ax1, ay1)} ${pt(ax2, ay2)} ${pt(cx, cy)} c`);
      lastCpX = ax2;
      lastCpY = ay2;
      prevCmd = cmd;
    } else if (upper === 'Q') {
      const qxRaw = cursor.readNumber();
      const qyRaw = cursor.readNumber();
      const x = cursor.readNumber();
      const y = cursor.readNumber();
      if (qxRaw === null || qyRaw === null || x === null || y === null) break;
      const qx = rel ? cx + qxRaw : qxRaw;
      const qy = rel ? cy + qyRaw : qyRaw;
      const ex = rel ? cx + x : x;
      const ey = rel ? cy + y : y;
      const cp1x = cx + (2 / 3) * (qx - cx);
      const cp1y = cy + (2 / 3) * (qy - cy);
      const cp2x = ex + (2 / 3) * (qx - ex);
      const cp2y = ey + (2 / 3) * (qy - ey);
      pathOps.push(`${pt(cp1x, cp1y)} ${pt(cp2x, cp2y)} ${pt(ex, ey)} c`);
      cx = ex;
      cy = ey;
      lastCpX = qx;
      lastCpY = qy;
      prevCmd = cmd;
    } else if (upper === 'A') {
      const rx = cursor.readNumber();
      const ry = cursor.readNumber();
      const rot = cursor.readNumber();
      const largeArc = cursor.readFlag();
      const sweep = cursor.readFlag();
      const x = cursor.readNumber();
      const y = cursor.readNumber();
      if (rx === null || ry === null || rot === null || largeArc === null || sweep === null || x === null || y === null) {
        break;
      }
      const ex = rel ? cx + x : x;
      const ey = rel ? cy + y : y;
      const cubics = arcToCubics(cx, cy, rx, ry, rot, largeArc, sweep, ex, ey);
      if (cubics === null) {
        pathOps.push(`${pt(ex, ey)} l`);
      } else {
        for (const seg of cubics) {
          pathOps.push(`${pt(seg.cp1x, seg.cp1y)} ${pt(seg.cp2x, seg.cp2y)} ${pt(seg.x, seg.y)} c`);
        }
      }
      cx = ex;
      cy = ey;
      prevCmd = cmd;
    } else {
      break;
    }
  }

  return pathOps;
}
