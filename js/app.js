// @ts-check
import {
  validate, validateOrange, validateCurrent, buildRows, totals, runningTotals, formatChance, formatAttempts,
} from './calc.js';
import { initPicker } from './picker.js';

const STORAGE_KEY = 'skillup:levels';
const DASH = '—';

/** @param {string} id */
const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const orangeInput = /** @type {HTMLInputElement} */ (el('orange'));
const yellowInput = /** @type {HTMLInputElement} */ (el('yellow'));
const grayInput = /** @type {HTMLInputElement} */ (el('gray'));
const currentInput = /** @type {HTMLInputElement} */ (el('current'));
const inputs = [orangeInput, yellowInput, grayInput, currentInput];
const status = el('status');
const tbody = el('rows');

/**
 * @param {string} text
 * @param {boolean} isError
 */
function setStatus(text, isError) {
  status.textContent = text;
  status.classList.toggle('status-error', isError);
}

/**
 * Fills the headline, band totals and split bar; dashes when there's nothing to show.
 * The orange count only shows when there are orange levels in the table.
 * @param {import('./calc.js').Totals | null} t
 * @param {string} range
 */
function setTotals(t, range) {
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

function render() {
  const v = validate(yellowInput.value, grayInput.value);
  const invalid = !v.ok && v.kind === 'invalid';
  yellowInput.setAttribute('aria-invalid', String(invalid));
  grayInput.setAttribute('aria-invalid', String(invalid));

  if (!v.ok) {
    orangeInput.setAttribute('aria-invalid', 'false');
    currentInput.setAttribute('aria-invalid', 'false');
    setStatus(v.message, invalid);
    setTotals(null, DASH);
    tbody.replaceChildren();
    return;
  }

  const orange = validateOrange(orangeInput.value, v.yellow);
  const current = validateCurrent(currentInput.value, v.yellow, v.gray, orange.orange);
  orangeInput.setAttribute('aria-invalid', String(orange.message !== null));
  currentInput.setAttribute('aria-invalid', String(current.message !== null));
  const problems = [orange.message, current.message].filter((m) => m !== null);
  if (problems.length) setStatus(problems.join(' '), true);
  else if (v.yellow === v.gray && current.from === v.gray) {
    // Nothing to craft for: say why rather than show a lone gray row.
    setStatus(orange.orange === null
      ? `Gray from ${v.gray}, with no yellow or green levels. If it's learned below ${v.gray}, enter that as orange.`
      : `Learned at ${v.gray} and gray from ${v.gray}, so it gives no skill-ups.`, false);
  } else setStatus('', false);

  const rows = buildRows(v.yellow, v.gray, current.from);
  const running = runningTotals(rows);
  const ups = v.gray - current.from;
  setTotals(totals(rows), `${current.from} to ${v.gray} · ${ups} skill-up${ups === 1 ? '' : 's'}`);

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
      orange: orangeInput.value, yellow: yellowInput.value, gray: grayInput.value, current: currentInput.value,
      recipe: picker.selected?.id ?? null,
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
      // Older saves have no `orange`, `current` or `recipe`.
      orangeInput.value = typeof saved.orange === 'string' ? saved.orange : '';
      currentInput.value = typeof saved.current === 'string' ? saved.current : '';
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
    // by hand for recipes the data has no learn level for, and the current level isn't tied to it.
    if (input === yellowInput || input === grayInput) picker.clear();
    render();
    save();
  });
}
el('levels').addEventListener('submit', (e) => e.preventDefault());

const savedId = restore();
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
  onDeselect: save,
});
