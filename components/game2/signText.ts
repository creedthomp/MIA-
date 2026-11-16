// Fitting a table-talk line onto the neon sign. Pure layout math — the sign
// components draw whatever this returns.

export interface SignStyle {
  charW: number; // average glyph advance as a fraction of font size
  lead: number; // line height as a fraction of font size
  padX: number;
  padY: number;
  minFont: number; // below this the sign is unreadable — drop it instead
  maxFont: number;
  wrap?: boolean; // also try wrapping by word, for tall narrow signs
}

export interface SignFit {
  lines: string[];
  font: number;
  w: number;
  h: number;
}

export const NEON_STYLE: SignStyle = { charW: 0.58, lead: 1.28, padX: 14, padY: 10, minFont: 11, maxFont: 20 };
export const NEON_SIDE_STYLE: SignStyle = { ...NEON_STYLE, wrap: true };

const WRAP_COLUMNS = [22, 18, 14, 12, 10]; // characters per row, widest first — ties keep the wider sign

// Greedy word wrap at `cols` characters
function wrapWords(line: string, cols: number): string[] {
  const rows: string[] = [];
  for (const word of line.split(" ")) {
    const last = rows[rows.length - 1];
    if (last && last.length + 1 + word.length <= cols) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
  }
  return rows;
}

// Ways to break a line at its clause boundaries: whole, every clause on its
// own row, and each two-row split
function layouts(line: string): string[][] {
  const parts = line.replace(/([,.]) /g, "$1\n").split("\n");
  const out = [[line]];
  if (parts.length > 2) out.push(parts);
  for (let k = 1; k < parts.length; k++) {
    out.push([parts.slice(0, k).join(" "), parts.slice(k).join(" ")]);
  }
  return out;
}

// Largest legible layout that fits the box, shrink-wrapped to its text
export function fitSign(line: string, maxW: number, maxH: number, s: SignStyle): SignFit | null {
  let best: SignFit | null = null;
  const candidates = s.wrap ? [...layouts(line), ...WRAP_COLUMNS.map((c) => wrapWords(line, c))] : layouts(line);
  for (const lines of candidates) {
    const longest = Math.max(...lines.map((l) => l.length));
    const font = Math.min(
      s.maxFont,
      (maxW - s.padX * 2) / (longest * s.charW),
      (maxH - s.padY * 2) / (lines.length * s.lead),
    );
    if (font < s.minFont || (best && font <= best.font)) continue;
    best = {
      lines,
      font,
      w: longest * s.charW * font + s.padX * 2,
      h: lines.length * s.lead * font + s.padY * 2,
    };
  }
  return best;
}
