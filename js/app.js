// @ts-check
import { validate, buildRows, totals, formatChance, formatAttempts } from './calc.js';

const STORAGE_KEY = 'skillup:levels';

/** @param {string} id */
const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const yellowInput = /** @type {HTMLInputElement} */ (el('yellow'));
const grayInput = /** @type {HTMLInputElement} */ (el('gray'));
const status = el('status');
const results = el('results');
const tbody = el('rows');

function render() {
  const v = validate(yellowInput.value, grayInput.value);
  const invalid = !v.ok && v.kind === 'invalid';
  yellowInput.setAttribute('aria-invalid', String(invalid));
  grayInput.setAttribute('aria-invalid', String(invalid));

  if (!v.ok) {
    status.textContent = v.message;
    status.classList.toggle('status-error', invalid);
    results.hidden = true;
    tbody.replaceChildren();
    return;
  }

  status.textContent = '';
  status.classList.remove('status-error');

  const rows = buildRows(v.yellow, v.gray);
  const t = totals(rows);
  el('total-yellow').textContent = String(t.yellow);
  el('total-green').textContent = String(t.green);
  el('total-overall').textContent = String(t.overall);
  el('summary').textContent = `Average attempts to go from ${v.yellow} to ${v.gray}.`;

  tbody.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.className = `band-${r.band}`;
    const level = document.createElement('td');
    level.textContent = String(r.level);
    const band = document.createElement('span');
    band.className = 'visually-hidden';
    band.textContent = ` (${r.band})`;
    level.append(band);
    const chance = document.createElement('td');
    chance.textContent = formatChance(r.chance);
    const attempts = document.createElement('td');
    attempts.textContent = formatAttempts(r.attempts);
    tr.append(level, chance, attempts);
    return tr;
  }));
  results.hidden = false;
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ yellow: yellowInput.value, gray: grayInput.value }));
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
    }
  } catch {
    // Ignore unreadable or corrupt storage.
  }
}

for (const input of [yellowInput, grayInput]) {
  input.addEventListener('input', () => {
    render();
    save();
  });
}
el('levels').addEventListener('submit', (e) => e.preventDefault());

restore();
render();
