// @ts-check
import {
  validate, validateCurrent, buildRows, totals, runningTotals, formatChance, formatAttempts,
} from './calc.js';

const STORAGE_KEY = 'skillup:levels';
const DASH = '—';

/** @param {string} id */
const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const yellowInput = /** @type {HTMLInputElement} */ (el('yellow'));
const grayInput = /** @type {HTMLInputElement} */ (el('gray'));
const currentInput = /** @type {HTMLInputElement} */ (el('current'));
const inputs = [yellowInput, grayInput, currentInput];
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
 * @param {{ yellow: number, green: number, overall: number } | null} t
 * @param {string} range
 */
function setTotals(t, range) {
  el('total-overall').textContent = t ? String(t.overall) : DASH;
  el('total-yellow').textContent = t ? String(t.yellow) : DASH;
  el('total-green').textContent = t ? String(t.green) : DASH;
  el('range').textContent = range;
  /** @param {number} n */
  const share = (n) => (t && t.overall ? `${(n / t.overall) * 100}%` : '0');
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
    currentInput.setAttribute('aria-invalid', 'false');
    setStatus(v.message, invalid);
    setTotals(null, DASH);
    tbody.replaceChildren();
    return;
  }

  const current = validateCurrent(currentInput.value, v.yellow, v.gray);
  currentInput.setAttribute('aria-invalid', String(current.message !== null));
  setStatus(current.message ?? '', current.message !== null);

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
      yellow: yellowInput.value, gray: grayInput.value, current: currentInput.value,
    }));
  } catch {
    // Storage can be unavailable (private browsing, disabled); remembering is a nicety.
  }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (saved && typeof saved.yellow === 'string' && typeof saved.gray === 'string') {
      yellowInput.value = saved.yellow;
      grayInput.value = saved.gray;
      // Saves from before the current-level field have no `current`.
      currentInput.value = typeof saved.current === 'string' ? saved.current : '';
    }
  } catch {
    // Ignore unreadable or corrupt storage.
  }
}

for (const input of inputs) {
  input.addEventListener('input', () => {
    render();
    save();
  });
}
el('levels').addEventListener('submit', (e) => e.preventDefault());

restore();
render();
