// @ts-check
// Skill-up math. No DOM here, so Node's test runner can import it directly.

/** Highest level the inputs accept. A UI guard against typos, not Forever's skill cap. */
export const MAX_LEVEL = 999;

/** @typedef {'yellow' | 'green' | 'gray'} Band */

/**
 * @typedef {object} Row
 * @property {number} level   Current skill level.
 * @property {number} chance  Skill-up chance, 0 to 1.
 * @property {number | null} attempts  Average attempts to gain the next level; null at gray.
 * @property {Band} band
 */

/**
 * @typedef {{ ok: true, yellow: number, gray: number }
 *   | { ok: false, kind: 'empty' | 'invalid', message: string }} Validation
 */

/**
 * Checks one raw input value.
 * @param {string} raw
 * @param {string} name  Field name for messages, e.g. "Yellow".
 * @returns {{ value: number } | { error: string } | { blank: true }}
 */
function parseLevel(raw, name) {
  const text = raw.trim();
  if (text === '') return { blank: true };
  if (!/^\d+$/.test(text)) return { error: `${name} level must be a whole number.` };
  const value = Number(text);
  if (value < 1) return { error: `${name} level must be at least 1.` };
  if (value > MAX_LEVEL) return { error: `${name} level can't be above ${MAX_LEVEL}.` };
  return { value };
}

/**
 * Validates the yellow and gray inputs as typed.
 * @param {string} yellowRaw
 * @param {string} grayRaw
 * @returns {Validation}
 */
export function validate(yellowRaw, grayRaw) {
  const y = parseLevel(yellowRaw, 'Yellow');
  const g = parseLevel(grayRaw, 'Gray');

  if ('error' in y) return { ok: false, kind: 'invalid', message: y.error };
  if ('error' in g) return { ok: false, kind: 'invalid', message: g.error };
  if ('blank' in y && 'blank' in g) {
    return { ok: false, kind: 'empty', message: 'Enter a yellow and a gray level.' };
  }
  if ('blank' in y) return { ok: false, kind: 'invalid', message: 'Enter a yellow level.' };
  if ('blank' in g) return { ok: false, kind: 'invalid', message: 'Enter a gray level.' };
  if (g.value <= y.value) {
    return { ok: false, kind: 'invalid', message: 'Gray level must be higher than yellow.' };
  }
  return { ok: true, yellow: y.value, gray: g.value };
}

/**
 * One row per skill level from yellow to gray, inclusive.
 * @param {number} yellow
 * @param {number} gray
 * @returns {Row[]}
 */
export function buildRows(yellow, gray) {
  const span = gray - yellow;
  /** @type {Row[]} */
  const rows = [];
  for (let level = yellow; level <= gray; level++) {
    const left = gray - level;
    /** @type {Band} */
    // Compare integers so exactly 50% is reliably green.
    const band = left === 0 ? 'gray' : 2 * left > span ? 'yellow' : 'green';
    rows.push({
      level,
      chance: left / span,
      attempts: left === 0 ? null : span / left,
      band,
    });
  }
  return rows;
}

/**
 * Rounds up, ignoring float noise (so 12.0000000001 stays 12). Never returns -0.
 * @param {number} x  A non-negative sum.
 */
function ceilClean(x) {
  return Math.max(0, Math.ceil(x - 1e-9));
}

/**
 * Average attempts per band, each rounded up; overall is their sum so the numbers add up.
 * @param {Row[]} rows
 * @returns {{ yellow: number, green: number, overall: number }}
 */
export function totals(rows) {
  let yellow = 0;
  let green = 0;
  for (const row of rows) {
    if (row.band === 'yellow') yellow += /** @type {number} */ (row.attempts);
    else if (row.band === 'green') green += /** @type {number} */ (row.attempts);
  }
  const y = ceilClean(yellow);
  const g = ceilClean(green);
  return { yellow: y, green: g, overall: y + g };
}

/**
 * Whole percent when exact, otherwise one decimal: 5%, 14.3%.
 * @param {number} chance  0 to 1.
 */
export function formatChance(chance) {
  const pct = Math.round(chance * 1000) / 10;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
}

/**
 * Two decimals, or a dash at gray.
 * @param {number | null} attempts
 */
export function formatAttempts(attempts) {
  return attempts === null ? '—' : attempts.toFixed(2);
}
