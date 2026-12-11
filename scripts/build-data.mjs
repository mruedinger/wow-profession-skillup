// @ts-check
// Builds data/recipes.json from Forever's game client tables, via wago.tools.
//
//   node scripts/build-data.mjs            # latest Forever build
//   node scripts/build-data.mjs 1.60.1.71346
//
// Yellow is SkillLineAbility.TrivialSkillLineRankLow and gray is TrivialSkillLineRankHigh.
// Exits non-zero, writing nothing, if the data fails a sanity check.

import { writeFile } from 'node:fs/promises';

const WAGO = 'https://wago.tools';
const PRODUCT = 'wowf'; // World of Warcraft: Forever
const OUT = new URL('../data/recipes.json', import.meta.url);

/** Crafting skill lines by ID. Mining is here for smelting. */
const PROFESSIONS = new Map([
  [171, 'Alchemy'],
  [164, 'Blacksmithing'],
  [185, 'Cooking'],
  [333, 'Enchanting'],
  [202, 'Engineering'],
  [129, 'First Aid'],
  [165, 'Leatherworking'],
  [186, 'Mining'],
  [197, 'Tailoring'],
]);

/** @param {string} url */
async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

/**
 * Minimal RFC 4180 parser: quoted fields, doubled quotes, commas and newlines inside quotes.
 * @param {string} text
 * @returns {Record<string, string>[]}
 */
export function parseCsv(text) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== '');
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

/** @returns {Promise<string>} */
async function latestBuild() {
  const builds = JSON.parse(await get(`${WAGO}/api/builds`))[PRODUCT];
  if (!Array.isArray(builds) || builds.length === 0) throw new Error(`No ${PRODUCT} builds listed`);
  builds.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return builds[0].version;
}

/** @param {string} table @param {string} build */
async function table(table, build) {
  return parseCsv(await get(`${WAGO}/db2/${table}/csv?build=${encodeURIComponent(build)}`));
}

async function main() {
  const build = process.argv[2] ?? (await latestBuild());
  console.log(`Forever build ${build}`);

  const [abilities, spellNames] = await Promise.all([
    table('SkillLineAbility', build),
    table('SpellName', build),
  ]);
  const names = new Map(spellNames.map((r) => [r.ID, r.Name_lang]));

  const skipped = { unnamed: 0, grayBelowYellow: 0, rankSpell: 0, duplicate: 0 };
  /** @type {Map<string, { id: number, name: string, profession: string, yellow: number, gray: number }>} */
  const recipes = new Map();

  for (const r of abilities) {
    const profession = PROFESSIONS.get(Number(r.SkillLine));
    const yellow = Number(r.TrivialSkillLineRankLow);
    const gray = Number(r.TrivialSkillLineRankHigh);
    if (!profession || !(gray > 0)) continue; // not a crafting recipe
    const name = names.get(r.Spell)?.trim();
    // Spells with no name are ones Forever removed (e.g. the original healing potions).
    if (!name) { skipped.unnamed++; continue; }
    // Profession rank spells ("Mining" 100/125), not recipes.
    if (name === profession) { skipped.rankSpell++; continue; }
    if (gray < yellow) { skipped.grayBelowYellow++; continue; }
    const key = `${profession}|${name}|${yellow}|${gray}`;
    const id = Number(r.Spell);
    const seen = recipes.get(key);
    if (seen) { skipped.duplicate++; if (id < seen.id) seen.id = id; continue; }
    recipes.set(key, { id, name, profession, yellow, gray });
  }

  const list = [...recipes.values()].sort((a, b) => a.profession.localeCompare(b.profession)
    || a.name.localeCompare(b.name) || a.yellow - b.yellow || a.id - b.id);

  // Sanity checks: a bad download must not replace good data.
  const counts = new Map([...PROFESSIONS.values()].map((p) => [p, 0]));
  for (const r of list) counts.set(r.profession, (counts.get(r.profession) ?? 0) + 1);
  const problems = [];
  if (list.length < 1000) problems.push(`only ${list.length} recipes`);
  for (const [p, n] of counts) if (n < 5) problems.push(`${p} has ${n} recipes`);
  for (const r of list) {
    if (!Number.isInteger(r.yellow) || r.yellow < 1 || r.gray > 999) problems.push(`bad levels: ${JSON.stringify(r)}`);
  }
  if (problems.length) {
    console.error(`Sanity check failed, data not written:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }

  // One recipe per line keeps diffs readable when the data is refreshed.
  const json = `{\n  "product": "${PRODUCT}",\n  "build": ${JSON.stringify(build)},\n  "source": "${WAGO}",\n  "recipes": [\n${
    list.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`;
  await writeFile(OUT, json);

  console.log(`Wrote ${list.length} recipes: ${[...counts].map(([p, n]) => `${p} ${n}`).join(', ')}`);
  console.log(`Skipped: ${Object.entries(skipped).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
