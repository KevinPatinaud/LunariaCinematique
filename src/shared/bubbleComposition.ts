import type { Bubble } from './model.js';
import { graphemes } from './textSegments.js';

// Upper envelope of Georgia and Godot 4.7's fallback advances at 28 px.
// No DOM/font installation is required to compile a film in Node.
const advances = new Map<string, number>();
function register(chars: string, widths: number[]) {
  Array.from(chars).forEach((ch, i) => advances.set(ch, widths[i]));
}
register('abcdefghijklmnopqrstuvwxyz', [16,17,14,17,16,10,16,18,9,9,16,9,27,18,17,17,17,12,14,11,18,15,23,15,15,13]);
register('ABCDEFGHIJKLMNOPQRSTUVWXYZ', [19,19,18,21,19,17,21,23,11,15,20,17,26,22,22,18,22,20,16,18,22,19,28,20,18,17]);
register('0123456789', [18,16,16,16,16,16,16,16,17,16]);
register(" .,;:!?-–—()'’«»…œŒ/\"", [7,8,8,9,9,10,14,11,19,28,11,11,7,7,17,17,23,27,28,14,12]);
function units(text: string) {
  let total = 0;
  for (const ch of text.normalize('NFD')) {
    if (!/\p{Mark}/u.test(ch)) total += advances.get(ch) ?? 28;
  }
  return total;
}

const dependent = /^(?:qui|que|dont|me|te|se|où|comme|avec|sans|sous|puisque|vers|je|tu|il|ils|elle|elles|de|du|un|une|les|le|la|des|pour|à|et|en|sur|dans|ou|ne|au|aux|ce|cette|mon|ton|son|nos|vos|leur|leurs|mes|tes|ses|«)$/iu;
const clause = /^(?:qui|que|dont|quand|mais|car|pourtant|alors)$/iu;

// Minimise the cost of the entire paragraph. Punctuation is a preference,
// never a mandatory break (e.g. "Bonjour, Tilleul !").
function paragraphLines(text: string, limit: number): string[] {
  const words: string[] = [];
  for (const token of text.trim().split(/[ \t]+/u)) {
    const word = token.replace(/[\u00a0\u202f]/gu, ' ');
    if (words.length && (/^[?!:;»,.…)]/u.test(word) || /[«(]$/u.test(words.at(-1)!))) {
      words[words.length - 1] += ' ' + word;
    } else words.push(word);
  }
  const parts: string[] = [];
  for (const word of words) {
    if (units(word) <= limit) { parts.push(word); continue; }
    let piece = '', used = 0;
    for (const glyph of graphemes(word)) {
      const advance = units(glyph);
      if (piece && used + advance > limit) { parts.push(piece); piece = ''; used = 0; }
      piece += glyph;
      used += advance;
    }
    parts.push(piece);
  }
  const widths = parts.map(units), count = parts.length;
  const costs = new Float64Array(count + 1), next = new Uint16Array(count);
  for (let i = count - 1; i >= 0; i--) {
    let used = 0;
    costs[i] = Infinity;
    for (let j = i; j < count; j++) {
      used += widths[j] + (i === j ? 0 : 7);
      if (used > limit && i !== j) break;
      const ratio = used / limit;
      let cost = costs[j + 1] + 1 + 2.6 * (1 - ratio) ** 2;
      if (j + 1 < count) {
        if (/[.?!…][»)]?$/u.test(parts[j])) cost -= .95;
        else if (/[,;:]$/u.test(parts[j])) cost -= .57;
        if (clause.test(parts[j + 1])) cost -= .35;
        if (dependent.test(parts[j]) || /^(?:(?:qu|d|l)['’])(?:il|ils|elle|elles|un|une)$/iu.test(parts[j])) cost += 1.65;
        if (/^(?:nous|vous|lui|ont|avons|avez|sont|seront)$/iu.test(parts[j])) cost += .48;
        if (/^(?:pas|plus|jamais)$/iu.test(parts[j + 1])) cost += .4;
      }
      if (i === j && ratio < .42) cost += 1.7;
      if (cost < costs[i]) { costs[i] = cost; next[i] = j + 1; }
    }
  }
  const lines: string[] = [];
  for (let i = 0; i < count; i = next[i]) lines.push(parts.slice(i, next[i]).join(' '));
  return lines;
}

function compose(b: Bubble) {
  const auto = b.layoutMode === 'auto', narration = b.kind === 'narration';
  const textured = b.style === 'simple' || b.style === 'ornate';
  const paper = b.kind === 'thought' && b.style === 'parchment';
  const panel = textured || narration;
  const paddingX = paper ? 62 : panel ? 58 : 28;
  const paddingY = panel ? 44 : 22;
  const paragraphs = b.text.replace(/\r\n?/gu, '\n').trim().split('\n');
  const authoredWidth = b.width * 1600, authoredHeight = b.height * 900;
  const maxWidth = auto ? (narration ? 880 : 1472) : authoredWidth;
  const maxHeight = auto ? 828 : authoredHeight;
  const capacity = Math.max(1, maxWidth - 2 * paddingX - 12);
  const fullWidth = units(b.text) * b.fontSize / 28;
  // Leave room to move a complete phrase to either side of the midpoint.
  // Explicit paragraphs already carry a rhythm and can use a longer line.
  const desired = auto && !narration
    ? Math.min(capacity, Math.max(438, Math.min(790, paragraphs.length > 1 ? 660 : fullWidth * .66)))
    : capacity;
  function fit(size: number, limit: number) {
    const lines = paragraphs.flatMap(p => paragraphLines(p, limit * 28 / size));
    const longest = Math.max(...lines.map(units)) * size / 28;
    const required = Math.ceil(2 * paddingY + size * (lines.length * 1.32 + .1));
    const width = auto ? (narration ? 880 : Math.min(maxWidth, Math.max(paper ? 210 : 190, Math.ceil(longest + 2 * paddingX + 12)))) : authoredWidth;
    const height = auto ? Math.min(maxHeight, Math.max(narration ? 174 : textured ? 140 : 100, required)) : authoredHeight;
    return { lines, width, height, fontSize:size, lineHeight:size * 1.32, paddingX, paddingY,
      overflow:required > height + 1e-6 || longest > width - 2 * paddingX + 1e-6 };
  }
  let layout = fit(b.fontSize, desired);
  const splitRecommended = layout.lines.length > (narration ? 3 : 4) || layout.overflow;
  if (layout.overflow && desired < capacity) layout = fit(b.fontSize, capacity);
  if (layout.overflow) {
    // An extreme draft or a manually constrained frame must still show all text.
    let low = 1, high = Math.ceil(b.fontSize) - 1;
    layout = fit(1, capacity);
    while (low <= high) {
      const size = Math.floor((low + high) / 2), candidate = fit(size, capacity);
      if (candidate.overflow) high = size - 1;
      else { layout = candidate; low = size + 1; }
    }
  }
  return { ...layout, splitRecommended };
}

const cache = new WeakMap<Bubble, { key:string; value:ReturnType<typeof compose> }>();
export function composedLayout(b: Bubble) {
  const key = JSON.stringify([b.text,b.fontSize,b.style,b.kind,b.layoutMode,b.width,b.height]);
  const hit = cache.get(b);
  if (hit?.key === key) return hit.value;
  const value = compose(b);
  cache.set(b, { key, value });
  return value;
}
