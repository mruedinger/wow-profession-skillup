// @ts-check
// Skill-up math. No DOM here, so Node's test runner can import it directly.

/** Highest level the inputs accept. A UI guard against typos, not Forever's skill cap. */
export const MAX_LEVEL = 999;

/** Most points the Working Overtime Legacy perk can have. */
export const MAX_POINTS = 5;

/** Skill-up chance bonus per Working Overtime point, in percent: 4/8/12/16/20%. */
export const PERCENT_PER_POINT = 4;

/** @typedef {'orange' | 'yellow' | 'green' | 'gray'} Band */

/**
 * @typedef {object} Row
 * @property {number} level   Current skill level.
 * @property {number | null} chance  Skill-up chance, 0 to 1; null at a target short of gray.
 * @property {number | null} attempts  Average attempts to gain the next level; null on the last row
 *   (gray, or the target), which is where you stop rather than a level you craft at.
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
 * Checks the optional orange input (the level the recipe is learned at) against a valid yellow level.
 * Blank means unknown; a rejected value is ignored and returns a message saying why.
 * @param {string} raw
 * @param {number} yellow
 * @returns {{ orange: number | null, message: string | null }}
 */
export function validateOrange(raw, yellow) {
  const text = raw.trim();
  if (text === '') return { orange: null, message: null };
  const ignored = 'Ignoring it.';
  if (!/^\d+$/.test(text) || Number(text) < 1) {
    return { orange: null, message: `Orange level must be a whole number from 1 up. ${ignored}` };
  }
  const value = Number(text);
  if (value > yellow) {
    return { orange: null, message: `Orange level ${value} is above yellow. ${ignored}` };
  }
  return { orange: value, message: null };
}

/**
 * Checks the optional current-level input against a valid yellow/gray pair and orange level, if known.
 * Blank starts the table at orange, or yellow when orange is unknown. A current level below yellow
 * starts it there, as long as it isn't below orange. Anything else falls back to the full range,
 * with a message saying why.
 * @param {string} raw
 * @param {number} yellow
 * @param {number} gray
 * @param {number | null} [orange]
 * @returns {{ from: number, message: string | null }}
 */
export function validateCurrent(raw, yellow, gray, orange = null) {
  const start = orange ?? yellow;
  const text = raw.trim();
  if (text === '') return { from: start, message: null };
  const full = 'Showing the full range.';
  if (!/^\d+$/.test(text) || Number(text) < 1) {
    return { from: start, message: `Current level must be a whole number from 1 up. ${full}` };
  }
  const value = Number(text);
  if (orange !== null && value < orange) {
    return { from: start, message: `Current level ${value} is below orange, where this recipe is learned. ${full}` };
  }
  if (value > gray) {
    return { from: start, message: `Current level ${value} is past gray, so this gives no skill-ups. ${full}` };
  }
  return { from: value, message: null };
}

/**
 * Checks the optional target-level input against the table's start level and gray.
 * Blank runs the table to gray. A target past gray also runs it to gray, with a note rather than an error,
 * since the target is the player's goal and stays set while they look at recipes that go gray sooner.
 * Anything else that can't be used is ignored with a message saying why.
 * @param {string} raw
 * @param {number} from  The table's start level, from `validateCurrent`.
 * @param {number} gray
 * @returns {{ to: number, message: string | null, note: string | null }}
 */
export function validateTarget(raw, from, gray) {
  const text = raw.trim();
  if (text === '') return { to: gray, message: null, note: null };
  const ignored = 'Ignoring it.';
  if (!/^\d+$/.test(text) || Number(text) < 1) {
    return { to: gray, message: `Target level must be a whole number from 1 up. ${ignored}`, note: null };
  }
  const value = Number(text);
  if (value <= from) {
    return { to: gray, message: `Target level ${value} isn't above the starting level, ${from}. ${ignored}`, note: null };
  }
  if (value > gray) {
    return { to: gray, message: null, note: `This goes gray at ${gray}, before your target of ${value}.` };
  }
  return { to: value, message: null, note: null };
}

/**
 * Reads a stored Working Overtime value: a whole number from 0 to `MAX_POINTS`, anything else is 0.
 * @param {unknown} value
 * @returns {number}
 */
export function validatePoints(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_POINTS ? value : 0;
}

/**
 * One row per skill level from `from` (default: yellow) to `to` (default: gray), inclusive.
 * Levels below yellow are orange: a guaranteed skill-up, one attempt each.
 * When yellow equals gray, the only other row is gray.
 * Bands always come from the full yellow-to-gray range, so starting or stopping part-way
 * doesn't move where green begins.
 * The last row is where you stop, not a level you craft at, so it has no attempts. At gray its
 * chance is 0%; at a target short of gray its chance is null, since it would only apply to the level after.
 * It keeps its band, which shows what colour the recipe is there.
 * Working Overtime `points` multiply the yellow and green chances by 1 + 4% per point, capped at 100%.
 * Bands still come from the base chance, so they match the recipe's colour in game.
 * @param {number} yellow
 * @param {number} gray
 * @param {number} [from]  Starting level, from 1 to gray.
 * @param {number} [to]  Last level, from `from` to gray.
 * @param {number} [points]  Working Overtime points, from 0 to `MAX_POINTS`.
 * @returns {Row[]}
 */
export function buildRows(yellow, gray, from = yellow, to = gray, points = 0) {
  if (!Number.isInteger(from) || from < 1 || from > gray) {
    throw new RangeError(`from (${from}) must be a whole number from 1 to gray (${gray})`);
  }
  if (!Number.isInteger(to) || to < from || to > gray) {
    throw new RangeError(`to (${to}) must be a whole number from ${from} to gray (${gray})`);
  }
  if (!Number.isInteger(points) || points < 0 || points > MAX_POINTS) {
    throw new RangeError(`points (${points}) must be a whole number from 0 to ${MAX_POINTS}`);
  }
  const span = gray - yellow;
  // chance = (left / span) × (percent / 100), kept as a ratio of whole numbers so the 100% cap is exact.
  // At 0 points it's (100 × left) / (100 × span), which divides to exactly left / span.
  const percent = 100 + PERCENT_PER_POINT * points;
  const full = 100 * span;
  /** @type {Row[]} */
  const rows = [];
  for (let level = from; level <= to; level++) {
    const left = gray - level;
    /** @type {Band} */
    // Compare integers so exactly 50% is reliably green.
    const band = level < yellow ? 'orange' : left === 0 ? 'gray' : 2 * left > span ? 'yellow' : 'green';
    if (level === to && to < gray) {
      rows.push({ level, chance: null, attempts: null, band });
    } else if (band === 'orange') {
      rows.push({ level, chance: 1, attempts: 1, band });
    } else if (left === 0) {
      rows.push({ level, chance: 0, attempts: null, band });
    } else {
      const scaled = percent * left;
      rows.push(scaled >= full
        ? { level, chance: 1, attempts: 1, band }
        : { level, chance: scaled / full, attempts: full / scaled, band });
    }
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

/** @typedef {{ orange: number, yellow: number, green: number, overall: number }} Totals */

/**
 * Average attempts per band, each rounded up; overall is their sum so the numbers add up.
 * Orange is already a whole number: one attempt per level.
 * @param {Row[]} rows
 * @returns {Totals}
 */
export function totals(rows) {
  let orange = 0;
  let yellow = 0;
  let green = 0;
  for (const row of rows) {
    if (row.attempts === null) continue;
    if (row.band === 'orange') orange += 1;
    else if (row.band === 'yellow') yellow += row.attempts;
    else green += row.attempts;
  }
  const y = ceilClean(yellow);
  const g = ceilClean(green);
  return { orange, yellow: y, green: g, overall: orange + y + g };
}

/**
 * Average attempts so far at each row, rounded the same way as `totals`
 * (each band rounded up, then summed), so the last one with a value equals the overall total.
 * Null on the last row (gray or the target).
 * @param {Row[]} rows
 * @returns {(number | null)[]}
 */
export function runningTotals(rows) {
  let orange = 0;
  let yellow = 0;
  let green = 0;
  return rows.map((row) => {
    if (row.attempts === null) return null;
    if (row.band === 'orange') orange += 1;
    else if (row.band === 'yellow') yellow += row.attempts;
    else green += row.attempts;
    return orange + ceilClean(yellow) + ceilClean(green);
  });
}

/**
 * Whole percent when exact, otherwise one decimal: 5%, 14.3%. A dash at a target short of gray.
 * @param {number | null} chance  0 to 1.
 */
export function formatChance(chance) {
  if (chance === null) return '—';
  const pct = Math.round(chance * 1000) / 10;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
}

/**
 * Two decimals, or a dash on the last row.
 * @param {number | null} attempts
 */
export function formatAttempts(attempts) {
  return attempts === null ? '—' : attempts.toFixed(2);
}
