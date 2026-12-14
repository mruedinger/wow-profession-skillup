// @ts-check
import {
  validate, validateOrange, validateCurrent, validateTarget, buildRows, totals, runningTotals, formatChance, formatAttempts,
  validatePoints, PERCENT_PER_POINT, MAX_POINTS,
} from './calc.js';
import { breakdown } from './materials.js';
import { initPicker } from './picker.js';

const STORAGE_KEY = 'skillup:levels';
const DASH = '—';

/** @param {string} id */
const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const orangeInput = /** @type {HTMLInputElement} */ (el('orange'));
const yellowInput = /** @type {HTMLInputElement} */ (el('yellow'));
const grayInput = /** @type {HTMLInputElement} */ (el('gray'));
const currentInput = /** @type {HTMLInputElement} */ (el('current'));
const targetInput = /** @type {HTMLInputElement} */ (el('target'));
const inputs = [orangeInput, yellowInput, grayInput, currentInput, targetInput];
const perkButton = el('perk');
const status = el('status');
const tbody = el('rows');
const reagentsButton = el('view-reagents');
const rawButton = el('view-raw');

/** @type {import('./picker.js').MaterialData | null} Null until the recipe data loads. */
let materials = null;
/** Whether the materials table shows raw materials rather than the recipe's own reagents. */
let showRaw = false;

/**
 * @param {string} text
 * @param {boolean} isError
 */
function setStatus(text, isError) {
  status.textContent = text;
  status.classList.toggle('status-error', isError);
}

/** Working Overtime points, 0 to `MAX_POINTS`. They belong to the character, so picking a recipe leaves them alone. */
let perkPoints = 0;

/** @param {number} p */
const percent = (p) => `${PERCENT_PER_POINT * p}%`;

/** Shows the perk's points on its button, in its tooltip and to screen readers. */
function renderPerk() {
  const p = perkPoints;
  perkButton.classList.toggle('perk-on', p > 0);
  el('perk-pip').textContent = `${p}/${MAX_POINTS}`;
  perkButton.setAttribute('aria-label', `Working Overtime perk, ${p} of ${MAX_POINTS} points`);
  /** @type {[string, string][]} */
  const lines = [
    ['perk-tip-name', 'Working Overtime'],
    ['perk-tip-rank', `Rank ${p}/${MAX_POINTS} · Legacy perk`],
  ];
  if (p > 0) {
    const times = (100 + PERCENT_PER_POINT * p) / 100;
    lines.push(['', `Increases your chance of a skill-up by ${percent(p)} (×${times.toFixed(2)}, up to 100%).`]);
  }
  if (p < MAX_POINTS) lines.push(['perk-tip-next', `${p ? 'Next rank' : 'First rank'}: ${percent(p + 1)}.`]);
  const hints = [p < MAX_POINTS && 'Click to add a point', p > 0 && 'right-click to remove one'].filter(Boolean).join(', ');
  lines.push(['perk-tip-hint', `${hints.charAt(0).toUpperCase()}${hints.slice(1)}.`]);
  el('perk-tip').replaceChildren(...lines.map(([className, text]) => {
    const line = document.createElement('p');
    if (className) line.className = className;
    line.textContent = text;
    return line;
  }));
}

/**
 * Sets the perk's points and updates everything that depends on them.
 * @param {number} p
 */
function setPerk(p) {
  const next = Math.min(MAX_POINTS, Math.max(0, p));
  if (next === perkPoints) return;
  perkPoints = next;
  renderPerk();
  render();
  save();
}

/**
 * Fills the headline, band totals and split bar; dashes when there's nothing to show.
 * The orange count only shows when there are orange levels in the table.
 * With Working Overtime points, the headline and the Chance column say the bonus is included.
 * @param {import('./calc.js').Totals | null} t
 * @param {string} range
 * @param {string} end  Where the totals run to: "gray", or a target level.
 */
function setTotals(t, range, end) {
  const bonus = perkPoints ? ` +${percent(perkPoints)}` : '';
  el('chance-head').textContent = `Chance${bonus}`;
  el('headline-label').textContent = `Avg. attempts to ${end}${bonus && ` · Working Overtime${bonus}`}`;
  el('total-overall').textContent = t ? String(t.overall) : DASH;
  el('total-orange').textContent = t ? String(t.orange) : DASH;
  el('count-orange').hidden = !t?.orange;
  el('total-yellow').textContent = t ? String(t.yellow) : DASH;
  el('total-green').textContent = t ? String(t.green) : DASH;
  el('range').textContent = range;
  /** @param {number} n */
  const share = (n) => (t && t.overall ? `${(n / t.overall) * 100}%` : '0');
  el('share-orange').style.width = share(t?.orange ?? 0);
  el('share-yellow').style.width = share(t?.yellow ?? 0);
  el('share-green').style.width = share(t?.green ?? 0);
}

/**
 * @param {string} className
 * @param {string} text
 */
function cell(className, text) {
  const td = document.createElement('td');
  if (className) td.className = className;
  td.textContent = text;
  return td;
}

/**
 * Whole numbers with thousands separators; fractions (amounts per craft) to two decimals: 1,725, 7.5, 0.33.
 * @param {number} n
 */
function formatAmount(n) {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? rounded.toLocaleString('en-US') : String(rounded);
}

/**
 * One materials row: a name, then numbers.
 * @param {string} name
 * @param {string[]} values
 * @param {string} [note]  Small text after the name.
 */
function materialRow(name, values, note = '') {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  th.scope = 'row';
  th.textContent = name;
  if (note) {
    const small = document.createElement('small');
    small.textContent = ` ${note}`;
    th.append(small);
  }
  tr.append(th, ...values.map((v) => cell('', v)));
  return tr;
}

/**
 * Fills the materials table for the selected recipe, or hides it when there's no recipe or nothing to craft.
 * "To green" is everything needed to stop once the recipe turns green; it's left out when
 * the range starts in green or has no green levels before the end, as it would be nothing or the same
 * as the last column.
 * @param {import('./calc.js').Totals | null} t
 * @param {string} end  Where the last column runs to: "gray", or a target level.
 */
function renderMaterials(t, end) {
  const reagents = materials && picker.selected?.reagents;
  el('materials').hidden = !(reagents && t?.overall);
  if (!materials || !reagents || !t?.overall) return;
  const { names, sources } = materials;

  const toGreen = t.orange + t.yellow;
  const attempts = t.green && toGreen ? [toGreen, t.overall] : [t.overall];
  const anyCrafted = reagents.some(([item]) => sources.has(item));
  const raw = showRaw && anyCrafted;
  el('materials-views').hidden = !anyCrafted;
  reagentsButton.setAttribute('aria-pressed', String(!raw));
  rawButton.setAttribute('aria-pressed', String(raw));
  el('materials-green').hidden = attempts.length === 1;
  el('materials-end').textContent = `To ${end}`;

  /** @param {number} item */
  const name = (item) => names.get(item) ?? `Unknown item #${item}`;
  const crafts = el('materials-crafts');
  if (raw) {
    // Per craft first; it can be a fraction when an intermediate makes more than one per craft.
    const parts = [breakdown(reagents, 1, sources, { whole: false }), ...attempts.map((n) => breakdown(reagents, n, sources))];
    el('materials-rows').replaceChildren(...[...parts[0].raw.keys()].map((item) => (
      materialRow(name(item), parts.map((p) => formatAmount(p.raw.get(item) ?? 0))))));
    const heading = document.createElement('tr');
    const th = document.createElement('th');
    th.colSpan = parts.length + 1;
    th.scope = 'rowgroup';
    th.textContent = 'Crafts along the way';
    heading.append(th);
    crafts.replaceChildren(heading, ...[...parts[0].crafts.keys()].map((item) => {
      const makes = sources.get(item)?.makes ?? 1;
      return materialRow(name(item), parts.map((p) => `${formatAmount(p.crafts.get(item) ?? 0)}×`),
        makes > 1 ? `(${makes} per craft)` : '');
    }));
  } else {
    el('materials-rows').replaceChildren(...reagents.map(([item, count]) => (
      materialRow(name(item), [count, ...attempts.map((n) => n * count)].map(formatAmount)))));
    crafts.replaceChildren();
  }
}

function render() {
  const v = validate(yellowInput.value, grayInput.value);
  const invalid = !v.ok && v.kind === 'invalid';
  yellowInput.setAttribute('aria-invalid', String(invalid));
  grayInput.setAttribute('aria-invalid', String(invalid));

  if (!v.ok) {
    for (const input of [orangeInput, currentInput, targetInput]) input.setAttribute('aria-invalid', 'false');
    setStatus(v.message, invalid);
    setTotals(null, DASH, 'gray');
    renderMaterials(null, 'gray');
    tbody.replaceChildren();
    return;
  }

  const orange = validateOrange(orangeInput.value, v.yellow);
  const current = validateCurrent(currentInput.value, v.yellow, v.gray, orange.orange);
  const target = validateTarget(targetInput.value, current.from, v.gray);
  orangeInput.setAttribute('aria-invalid', String(orange.message !== null));
  currentInput.setAttribute('aria-invalid', String(current.message !== null));
  targetInput.setAttribute('aria-invalid', String(target.message !== null));
  const problems = [orange.message, current.message, target.message].filter((m) => m !== null);
  if (problems.length) setStatus([...problems, target.note ?? ''].join(' ').trim(), true);
  else if (v.yellow === v.gray && current.from === v.gray) {
    // Nothing to craft for: say why rather than show a lone gray row.
    setStatus(orange.orange === null
      ? `Gray from ${v.gray}, with no yellow or green levels. If it's learned below ${v.gray}, enter that as orange.`
      : `Learned at ${v.gray} and gray from ${v.gray}, so it gives no skill-ups.`, false);
  } else setStatus(target.note ?? '', false);

  const rows = buildRows(v.yellow, v.gray, current.from, target.to, perkPoints);
  const running = runningTotals(rows);
  const ups = target.to - current.from;
  const t = totals(rows);
  const end = target.to < v.gray ? String(target.to) : 'gray';
  setTotals(t, `${current.from} to ${target.to} · ${ups} skill-up${ups === 1 ? '' : 's'}`, end);
  renderMaterials(t, end);

  tbody.replaceChildren(...rows.map((r, i) => {
    const tr = document.createElement('tr');
    tr.className = `band-${r.band}`;
    const level = cell('level', String(r.level));
    const band = document.createElement('span');
    band.className = 'visually-hidden';
    band.textContent = ` (${r.band})`;
    level.append(band);
    const run = running[i];
    tr.append(
      level,
      cell('', formatChance(r.chance)),
      cell('', formatAttempts(r.attempts)),
      cell('running', run === null ? DASH : String(run)),
    );
    return tr;
  }));
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      orange: orangeInput.value, yellow: yellowInput.value, gray: grayInput.value,
      current: currentInput.value, target: targetInput.value,
      recipe: picker.selected?.id ?? null,
      raw: showRaw,
      points: perkPoints,
    }));
  } catch {
    // Storage can be unavailable (private browsing, disabled); remembering is a nicety.
  }
}

/**
 * Restores the last inputs; returns the saved recipe ID, if any.
 * @returns {number | null}
 */
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved && typeof saved.yellow === 'string' && typeof saved.gray === 'string') {
      yellowInput.value = saved.yellow;
      grayInput.value = saved.gray;
      // Older saves have no `orange`, `current`, `target`, `recipe`, `raw` or `points`.
      showRaw = saved.raw === true;
      perkPoints = validatePoints(saved.points);
      orangeInput.value = typeof saved.orange === 'string' ? saved.orange : '';
      currentInput.value = typeof saved.current === 'string' ? saved.current : '';
      targetInput.value = typeof saved.target === 'string' ? saved.target : '';
      return Number.isInteger(saved.recipe) ? saved.recipe : null;
    }
  } catch {
    // Ignore unreadable or corrupt storage.
  }
  return null;
}

for (const input of inputs) {
  input.addEventListener('input', () => {
    // Hand-edited yellow or gray no longer describe the selected recipe. Orange can be filled in
    // by hand for recipes the data has no learn level for, and the current and target levels aren't tied to it.
    if (input === yellowInput || input === grayInput) picker.clear();
    render();
    save();
  });
}
// Like a talent button: click adds a point and right-click removes one; neither goes past 0 or full rank.
// Touch screens have no right-click, so a long press removes a point there instead. Arrow keys step up and down.
const LONG_PRESS_MS = 450;
/** @type {number | undefined} */
let pressTimer;
/** Set when a long press has just removed a point, so the click that ends it doesn't add one back. */
let longPressed = false;
/** What the last press was made with: 'mouse', 'touch' or 'pen'. */
let pressType = '';
const cancelPress = () => clearTimeout(pressTimer);
perkButton.addEventListener('pointerdown', (e) => {
  longPressed = false;
  pressType = e.pointerType;
  if (e.pointerType !== 'touch') return;
  pressTimer = window.setTimeout(() => {
    longPressed = true;
    setPerk(perkPoints - 1);
  }, LONG_PRESS_MS);
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) perkButton.addEventListener(type, cancelPress);
perkButton.addEventListener('click', () => {
  if (longPressed) longPressed = false;
  else setPerk(perkPoints + 1);
});
perkButton.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  // A long press on touch also fires contextmenu (Android); the timer handles that.
  if (pressType === 'touch') return;
  setPerk(perkPoints - 1);
});
perkButton.addEventListener('keydown', (e) => {
  const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  setPerk(perkPoints + step);
});
for (const button of [reagentsButton, rawButton]) {
  button.addEventListener('click', () => {
    showRaw = button === rawButton;
    render();
    save();
  });
}
el('levels').addEventListener('submit', (e) => e.preventDefault());

const savedId = restore();
renderPerk();
render();

// Search loads its data separately: if that fails, only search turns off.
const picker = initPicker({
  savedId,
  stillMatches: (r) => yellowInput.value.trim() === String(r.yellow) && grayInput.value.trim() === String(r.gray),
  onSelect: (r) => {
    orangeInput.value = r.orange === undefined ? '' : String(r.orange);
    yellowInput.value = String(r.yellow);
    grayInput.value = String(r.gray);
    render();
    save();
  },
  onDeselect: () => {
    render();
    save();
  },
  onLoad: (data) => {
    materials = data;
    render();
  },
});
