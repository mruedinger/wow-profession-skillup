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
  // Gray can equal yellow: some recipes go straight from orange to gray.
  if (g.value < y.value) {
    return { ok: false, kind: 'invalid', message: "Gray level can't be below yellow." };
  }
  return { ok: true, yellow: y.value, gray: g.value };
}

/**
 * Checks the optional current-level input against a valid yellow/gray pair.
 * Blank, or anything outside yellow to gray, starts the table at yellow;
 * a rejected value also returns a message saying why.
 * @param {string} raw
 * @param {number} yellow
 * @param {number} gray
 * @returns {{ from: number, message: string | null }}
 */
export function validateCurrent(raw, yellow, gray) {
  const text = raw.trim();
  if (text === '') return { from: yellow, message: null };
  const full = 'Showing the full range.';
  if (!/^\d+$/.test(text)) {
    return { from: yellow, message: `Current level must be a whole number. ${full}` };
  }
  const value = Number(text);
  if (value < yellow) {
    return { from: yellow, message: `Current level ${value} is below yellow, where a skill-up is guaranteed. ${full}` };
  }
  if (value > gray) {
    return { from: yellow, message: `Current level ${value} is past gray, so this gives no skill-ups. ${full}` };
  }
  return { from: value, message: null };
}

/**
 * One row per skill level from `from` (default: yellow) to gray, inclusive.
 * When yellow equals gray that's a single gray row.
 * Bands always come from the full yellow-to-gray range, so starting part-way
 * doesn't move where green begins.
 * @param {number} yellow
 * @param {number} gray
 * @param {number} [from]  Starting level, from yellow to gray.
 * @returns {Row[]}
 */
export function buildRows(yellow, gray, from = yellow) {
  if (from < yellow || from > gray) {
    throw new RangeError(`from (${from}) must be between yellow (${yellow}) and gray (${gray})`);
  }
  const span = gray - yellow;
  /** @type {Row[]} */
  const rows = [];
  for (let level = from; level <= gray; level++) {
    const left = gray - level;
    /** @type {Band} */
    // Compare integers so exactly 50% is reliably green.
    const band = left === 0 ? 'gray' : 2 * left > span ? 'yellow' : 'green';
    rows.push({
      level,
      chance: span === 0 ? 0 : left / span,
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
 * Average attempts so far at each row, rounded the same way as `totals`
 * (each band rounded up, then summed), so the last one equals the overall total.
 * Null at gray.
 * @param {Row[]} rows
 * @returns {(number | null)[]}
 */
export function runningTotals(rows) {
  let yellow = 0;
  let green = 0;
  return rows.map((row) => {
    if (row.attempts === null) return null;
    if (row.band === 'yellow') yellow += row.attempts;
    else green += row.attempts;
    return ceilClean(yellow) + ceilClean(green);
  });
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
