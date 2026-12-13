import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validate, validateOrange, validateCurrent, validateTarget, buildRows, totals, runningTotals, formatChance, formatAttempts, MAX_LEVEL,
  validatePoints, MAX_POINTS,
} from '../js/calc.js';

/** @param {ReturnType<typeof buildRows>} rows @param {number} level */
function row(rows, level) {
  const r = rows.find((x) => x.level === level);
  assert.ok(r, `no row for level ${level}`);
  return r;
}

test('yellow 125, gray 145: per-level rows', () => {
  const rows = buildRows(125, 145);
  assert.equal(rows.length, 21);
  assert.equal(rows[0].level, 125);
  assert.equal(rows.at(-1)?.level, 145);

  const r125 = row(rows, 125);
  assert.equal(formatChance(r125.chance), '100%');
  assert.equal(formatAttempts(r125.attempts), '1.00');
  assert.equal(r125.band, 'yellow');

  const r135 = row(rows, 135);
  assert.equal(formatChance(r135.chance), '50%');
  assert.equal(formatAttempts(r135.attempts), '2.00');
  assert.equal(r135.band, 'green');

  const r144 = row(rows, 144);
  assert.equal(formatChance(r144.chance), '5%');
  assert.equal(formatAttempts(r144.attempts), '20.00');
  assert.equal(r144.band, 'green');

  const r145 = row(rows, 145);
  assert.equal(formatChance(r145.chance), '0%');
  assert.equal(r145.attempts, null);
  assert.equal(formatAttempts(r145.attempts), '—');
  assert.equal(r145.band, 'gray');

  assert.equal(row(rows, 134).band, 'yellow'); // 55%
});

test('yellow 125, gray 145: totals', () => {
  assert.deepEqual(totals(buildRows(125, 145)), { orange: 0, yellow: 14, green: 59, overall: 73 });
});

test('yellow 5, gray 10: totals', () => {
  assert.deepEqual(totals(buildRows(5, 10)), { orange: 0, yellow: 4, green: 8, overall: 12 });
});

test('span of 1: the only craftable level is a guaranteed yellow', () => {
  const rows = buildRows(10, 11);
  assert.equal(rows.length, 2);
  assert.equal(row(rows, 10).band, 'yellow');
  assert.deepEqual(totals(rows), { orange: 0, yellow: 1, green: 0, overall: 1 });
});

test('span of 2: the 50% level is green', () => {
  const rows = buildRows(10, 12);
  assert.equal(row(rows, 11).band, 'green');
  assert.deepEqual(totals(rows), { orange: 0, yellow: 1, green: 2, overall: 3 });
});

test('span of 4: an exact whole-number band total is not bumped up', () => {
  // Green is 4/2 + 4/1 = 6 exactly.
  assert.deepEqual(totals(buildRows(10, 14)), { orange: 0, yellow: 3, green: 6, overall: 9 });
});

test('totals: overall is always the sum of the rounded bands', () => {
  for (let span = 1; span <= 100; span++) {
    const t = totals(buildRows(1, 1 + span));
    assert.equal(t.overall, t.yellow + t.green, `span ${span}`);
  }
});

test('formatChance: one decimal when not whole', () => {
  assert.equal(formatChance(1 / 7), '14.3%');
  assert.equal(formatChance(2 / 3), '66.7%');
  assert.equal(formatChance(0.55), '55%');
});

test('validate: accepts whole numbers, trims whitespace', () => {
  assert.deepEqual(validate(' 125 ', '145'), { ok: true, yellow: 125, gray: 145 });
});

test('validate: both blank is the neutral empty state', () => {
  const v = validate('', '  ');
  assert.equal(v.ok, false);
  assert.equal(!v.ok && v.kind, 'empty');
});

test('validate: rejects bad input with a message', () => {
  const cases = [
    ['125', ''],
    ['', '145'],
    ['145', '125'],
    ['12.5', '145'],
    ['125', '14e1'],
    ['abc', '145'],
    ['-5', '10'],
    ['0', '10'],
    ['125', String(MAX_LEVEL + 1)],
  ];
  for (const [y, g] of cases) {
    const v = validate(y, g);
    assert.equal(v.ok, false, `${y}/${g} should be invalid`);
    assert.ok(!v.ok && v.kind === 'invalid' && v.message.length > 0, `${y}/${g} message`);
  }
});

test('yellow equal to gray: valid, one gray row, nothing to do', () => {
  assert.deepEqual(validate('165', '165'), { ok: true, yellow: 165, gray: 165 });
  const rows = buildRows(165, 165);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { level: 165, chance: 0, attempts: null, band: 'gray' });
  assert.deepEqual(totals(rows), { orange: 0, yellow: 0, green: 0, overall: 0 });
  assert.deepEqual(runningTotals(rows), [null]);
  assert.deepEqual(validateCurrent('165', 165, 165), { from: 165, message: null });
});

test('validateCurrent: blank or in range sets the start level', () => {
  assert.deepEqual(validateCurrent('', 125, 145), { from: 125, message: null });
  assert.deepEqual(validateCurrent('  ', 125, 145), { from: 125, message: null });
  assert.deepEqual(validateCurrent('125', 125, 145), { from: 125, message: null });
  assert.deepEqual(validateCurrent(' 135 ', 125, 145), { from: 135, message: null });
  assert.deepEqual(validateCurrent('145', 125, 145), { from: 145, message: null });
});

test('validateCurrent: past gray or junk falls back to yellow with a message', () => {
  for (const raw of ['0', '146', '9999', '13.5', 'abc', '-130']) {
    const c = validateCurrent(raw, 125, 145);
    assert.equal(c.from, 125, raw);
    assert.ok(c.message && c.message.length > 0, `${raw} message`);
  }
  assert.match(/** @type {string} */ (validateCurrent('146', 125, 145).message), /past gray/);
});

test('validateCurrent: below yellow starts there, with no orange level known', () => {
  assert.deepEqual(validateCurrent('124', 125, 145), { from: 124, message: null });
  assert.deepEqual(validateCurrent('1', 125, 145), { from: 1, message: null });
});

test('validateCurrent: with an orange level, blank starts at orange and below orange falls back to it', () => {
  assert.deepEqual(validateCurrent('', 125, 145, 100), { from: 100, message: null });
  assert.deepEqual(validateCurrent('110', 125, 145, 100), { from: 110, message: null });
  assert.deepEqual(validateCurrent('100', 125, 145, 100), { from: 100, message: null });
  const below = validateCurrent('99', 125, 145, 100);
  assert.equal(below.from, 100);
  assert.match(/** @type {string} */ (below.message), /below orange/);
  assert.equal(validateCurrent('146', 125, 145, 100).from, 100);
});

test('validateOrange: blank is unknown; whole numbers up to yellow are kept', () => {
  assert.deepEqual(validateOrange('', 125), { orange: null, message: null });
  assert.deepEqual(validateOrange(' 75 ', 125), { orange: 75, message: null });
  assert.deepEqual(validateOrange('1', 125), { orange: 1, message: null });
  assert.deepEqual(validateOrange('125', 125), { orange: 125, message: null });
});

test('validateOrange: junk or above yellow is ignored with a message', () => {
  for (const raw of ['0', '126', '7.5', 'abc', '-5']) {
    const o = validateOrange(raw, 125);
    assert.equal(o.orange, null, raw);
    assert.ok(o.message && o.message.length > 0, `${raw} message`);
  }
  assert.match(/** @type {string} */ (validateOrange('126', 125).message), /above yellow/);
});

test('orange levels: a guaranteed skill-up each, then the usual bands', () => {
  // Westfall Stew: orange 75, yellow 115, gray 155.
  const rows = buildRows(115, 155, 75);
  assert.equal(rows.length, 81);
  assert.deepEqual(rows[0], { level: 75, chance: 1, attempts: 1, band: 'orange' });
  assert.deepEqual(row(rows, 114), { level: 114, chance: 1, attempts: 1, band: 'orange' });
  assert.equal(row(rows, 115).band, 'yellow');
  assert.equal(formatChance(row(rows, 115).chance), '100%');
  assert.equal(row(rows, 135).band, 'green');
  const yellowOnly = totals(buildRows(115, 155));
  assert.deepEqual(totals(rows), {
    orange: 40, yellow: yellowOnly.yellow, green: yellowOnly.green, overall: 40 + yellowOnly.overall,
  });
});

test('orange levels: running total counts one per level, then carries on', () => {
  const rows = buildRows(125, 145, 120);
  const run = runningTotals(rows);
  assert.deepEqual(run.slice(0, 6), [1, 2, 3, 4, 5, 6]); // 120–124 orange, then 125 is a sure yellow
  assert.equal(run.at(-2), 5 + 73);
  assert.equal(run.at(-1), null);
});

test('yellow equal to gray, with orange below: orange rows then gray', () => {
  const rows = buildRows(165, 165, 160);
  assert.deepEqual(rows.map((r) => r.band), ['orange', 'orange', 'orange', 'orange', 'orange', 'gray']);
  assert.deepEqual(totals(rows), { orange: 5, yellow: 0, green: 0, overall: 5 });
  assert.deepEqual(runningTotals(rows), [1, 2, 3, 4, 5, null]);
});

test('buildRows from a current level: bands still use the full range', () => {
  const rows = buildRows(125, 145, 130);
  assert.equal(rows.length, 16);
  assert.equal(rows[0].level, 130);
  assert.equal(row(rows, 134).band, 'yellow');
  assert.equal(row(rows, 135).band, 'green');
  assert.equal(formatChance(row(rows, 130).chance), '75%');
});

test('buildRows rejects a start level below 1 or past gray', () => {
  assert.throws(() => buildRows(125, 145, 0), RangeError);
  assert.throws(() => buildRows(125, 145, 146), RangeError);
  assert.throws(() => buildRows(125, 145, 12.5), RangeError);
});

test('current at gray: one gray row and nothing to do', () => {
  const rows = buildRows(125, 145, 145);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].band, 'gray');
  assert.deepEqual(totals(rows), { orange: 0, yellow: 0, green: 0, overall: 0 });
  assert.deepEqual(runningTotals(rows), [null]);
});

test('yellow 125, gray 145 from 130: totals and running totals', () => {
  // Yellow 20/15 + 20/14 + 20/13 + 20/12 + 20/11 ≈ 7.79 → 8; green 20 × H(10) ≈ 58.58 → 59.
  const rows = buildRows(125, 145, 130);
  assert.deepEqual(totals(rows), { orange: 0, yellow: 8, green: 59, overall: 67 });
  const run = runningTotals(rows);
  assert.equal(run[0], 2); // 1.33 rounds up
  assert.equal(run[1], 3); // 1.33 + 1.43 = 2.76
  assert.equal(run[5], 10); // all yellow (8) + first green level (2)
  assert.equal(run.at(-2), 67);
  assert.equal(run.at(-1), null);
});

test('yellow 125, gray 145 from 135: all green', () => {
  const rows = buildRows(125, 145, 135);
  assert.deepEqual(totals(rows), { orange: 0, yellow: 0, green: 59, overall: 59 });
  assert.deepEqual(runningTotals(rows).slice(0, 3), [2, 5, 7]); // 2, 4.22, 6.72
});

test('running total always ends on the overall total and never decreases, for any target', () => {
  for (let span = 0; span <= 40; span++) {
    const gray = 100 + span;
    for (let from = 90; from <= gray; from++) {
      for (let to = from; to <= gray; to++) {
        const rows = buildRows(100, gray, from, to);
        const run = runningTotals(rows);
        assert.equal(run.at(-1), null, `span ${span} from ${from} to ${to}: last row is the endpoint`);
        const live = run.filter((x) => x !== null);
        assert.equal(live.length, rows.length - 1);
        assert.equal(live.at(-1) ?? 0, totals(rows).overall, `span ${span} from ${from} to ${to}`);
        for (let i = 1; i < live.length; i++) {
          assert.ok(/** @type {number} */ (live[i]) >= /** @type {number} */ (live[i - 1]));
        }
      }
    }
  }
});

test('validateTarget: blank runs to gray; a level above the start and up to gray is kept', () => {
  assert.deepEqual(validateTarget('', 150, 200), { to: 200, message: null, note: null });
  assert.deepEqual(validateTarget(' 177 ', 150, 200), { to: 177, message: null, note: null });
  assert.deepEqual(validateTarget('151', 150, 200), { to: 151, message: null, note: null });
  assert.deepEqual(validateTarget('200', 150, 200), { to: 200, message: null, note: null });
});

test('validateTarget: past gray runs to gray with a note, not an error', () => {
  const t = validateTarget('225', 150, 200);
  assert.equal(t.to, 200);
  assert.equal(t.message, null);
  assert.match(/** @type {string} */ (t.note), /gray at 200, before your target of 225/);
});

test('validateTarget: junk, or at or below the start, is ignored with a message', () => {
  for (const raw of ['0', '150', '140', '17.7', 'abc', '-177']) {
    const t = validateTarget(raw, 150, 200);
    assert.equal(t.to, 200, raw);
    assert.ok(t.message && t.message.length > 0, `${raw} message`);
    assert.equal(t.note, null, raw);
  }
  assert.match(/** @type {string} */ (validateTarget('150', 150, 200).message), /isn't above the starting level, 150/);
});

test('target: Black Silk Pack from 150 to 177 (yellow)', () => {
  // Orange 150, yellow 170, gray 200. 20 orange + 7.82 yellow → 20 + 8.
  const rows = buildRows(170, 200, 150, 177);
  assert.equal(rows.length, 28);
  assert.equal(rows[0].level, 150);
  assert.deepEqual(rows.at(-1), { level: 177, chance: null, attempts: null, band: 'yellow' });
  assert.equal(formatChance(null), '—');
  assert.deepEqual(totals(rows), { orange: 20, yellow: 8, green: 0, overall: 28 });
  const run = runningTotals(rows);
  assert.equal(run.at(-2), 28);
  assert.equal(run.at(-1), null);
  // Row 176 is still a level you craft at.
  assert.equal(formatChance(row(rows, 176).chance), '80%');
});

test('target: stopping in green keeps green attempts, up to the target only', () => {
  // Green starts at 185.
  const rows = buildRows(170, 200, 150, 190);
  assert.equal(rows.at(-1)?.band, 'green');
  assert.equal(rows.at(-1)?.attempts, null);
  const t = totals(rows);
  const full = totals(buildRows(170, 200, 150));
  assert.equal(t.orange, 20);
  assert.equal(t.yellow, full.yellow);
  assert.ok(t.green > 0 && t.green < full.green);
});

test('target: stopping in orange counts one per level', () => {
  const rows = buildRows(170, 200, 150, 160);
  assert.equal(rows.length, 11);
  assert.deepEqual(rows.at(-1), { level: 160, chance: null, attempts: null, band: 'orange' });
  assert.deepEqual(totals(rows), { orange: 10, yellow: 0, green: 0, overall: 10 });
});

test('target: at gray is the same as no target', () => {
  assert.deepEqual(buildRows(170, 200, 150, 200), buildRows(170, 200, 150));
});

test('buildRows rejects a target below the start or past gray', () => {
  assert.throws(() => buildRows(125, 145, 130, 129), RangeError);
  assert.throws(() => buildRows(125, 145, 130, 146), RangeError);
  assert.throws(() => buildRows(125, 145, 130, 140.5), RangeError);
});

test('Working Overtime: 0 points matches the base formula exactly', () => {
  for (let yellow = 1; yellow <= 40; yellow++) {
    for (let gray = yellow; gray <= yellow + 50; gray++) {
      const span = gray - yellow;
      for (const r of buildRows(yellow, gray, 1, gray, 0)) {
        const left = gray - r.level;
        if (r.level < yellow) {
          assert.equal(r.chance, 1);
          assert.equal(r.attempts, 1);
        } else {
          assert.equal(r.chance, span === 0 ? 0 : left / span, `${yellow}/${gray} at ${r.level}`);
          assert.equal(r.attempts, left === 0 ? null : span / left, `${yellow}/${gray} at ${r.level}`);
        }
      }
    }
  }
  assert.deepEqual(buildRows(125, 145, 125, 145, 0), buildRows(125, 145));
});

test('Working Overtime: 100/140 at 5 points', () => {
  const rows = buildRows(100, 140, 100, 140, 5);
  const r120 = row(rows, 120);
  assert.equal(formatChance(r120.chance), '60%');
  assert.equal(r120.band, 'green');
  for (let level = 100; level <= 106; level++) {
    assert.equal(row(rows, level).chance, 1, `level ${level}`);
    assert.equal(row(rows, level).attempts, 1, `level ${level}`);
    assert.equal(row(rows, level).band, 'yellow', `level ${level}`);
  }
  assert.equal(formatChance(row(rows, 107).chance), '99%');
  assert.equal(formatChance(row(rows, 139).chance), '3%');
  assert.equal(row(rows, 140).chance, 0);
  assert.equal(row(rows, 140).attempts, null);
  assert.equal(row(rows, 140).band, 'gray');
});

test('Working Overtime: 100/140 overall total by points', () => {
  const overall = (points) => totals(buildRows(100, 140, 100, 140, points)).overall;
  assert.equal(overall(0), 172);
  assert.equal(overall(1), 166);
  assert.equal(overall(5), 144);
  for (let p = 1; p <= MAX_POINTS; p++) assert.ok(overall(p) < overall(p - 1), `${p} points`);
});

test('Working Overtime: bands never move, orange stays one attempt, running total ends on the total', () => {
  for (const [yellow, gray, from] of [[100, 140, 75], [125, 145, 1], [10, 11, 5], [165, 165, 150], [10, 12, 10]]) {
    const base = buildRows(yellow, gray, from);
    for (let p = 0; p <= MAX_POINTS; p++) {
      const rows = buildRows(yellow, gray, from, gray, p);
      assert.deepEqual(rows.map((r) => r.band), base.map((r) => r.band), `${yellow}/${gray} at ${p} points`);
      for (const r of rows) {
        if (r.band === 'orange') assert.deepEqual([r.chance, r.attempts], [1, 1]);
        if (r.band === 'gray') assert.deepEqual([r.chance, r.attempts], [0, null]);
        if (r.chance !== null) assert.ok(r.chance <= 1);
      }
      const t = totals(rows);
      assert.equal(t.overall, t.orange + t.yellow + t.green);
      assert.equal(t.orange, Math.max(0, yellow - from));
      assert.equal(runningTotals(rows).filter((x) => x !== null).at(-1) ?? 0, t.overall);
    }
  }
});

test('Working Overtime: a target short of gray still has no chance on its row', () => {
  const r = buildRows(100, 140, 100, 120, 5).at(-1);
  assert.deepEqual([r?.level, r?.chance, r?.attempts, r?.band], [120, null, null, 'green']);
});

test('buildRows rejects points outside 0 to 5', () => {
  assert.throws(() => buildRows(100, 140, 100, 140, -1), RangeError);
  assert.throws(() => buildRows(100, 140, 100, 140, 6), RangeError);
  assert.throws(() => buildRows(100, 140, 100, 140, 1.5), RangeError);
});

test('validatePoints: whole numbers 0 to 5 are kept, anything else is 0', () => {
  for (let p = 0; p <= MAX_POINTS; p++) assert.equal(validatePoints(p), p);
  for (const bad of [-1, 6, 2.5, '3', null, undefined, NaN]) assert.equal(validatePoints(bad), 0);
});
