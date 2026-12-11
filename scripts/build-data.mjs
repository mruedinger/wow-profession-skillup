// @ts-check
// Builds data/recipes.json from Forever's game client tables, via wago.tools.
//
//   node scripts/build-data.mjs            # latest Forever build
//   node scripts/build-data.mjs 1.60.1.71346
//
// Yellow is SkillLineAbility.TrivialSkillLineRankLow and gray is TrivialSkillLineRankHigh.
// Orange is the level a recipe is learned at, the lowest of: the recipe item's required skill,
// the trainer's level (data/trainer-levels.json, from Wowhead), or 1 for recipes learned with the profession.
// Exits non-zero, writing nothing, if the data fails a sanity check.

import { readFile, writeFile } from 'node:fs/promises';

const WAGO = 'https://wago.tools';
const PRODUCT = 'wowf'; // World of Warcraft: Forever
const OUT = new URL('../data/recipes.json', import.meta.url);
const TRAINER_LEVELS = new URL('../data/trainer-levels.json', import.meta.url);

/** SpellEffect.Effect for "learn spell": a recipe item's on-use spell that teaches the recipe. */
const EFFECT_LEARN_SPELL = '36';
/** SkillLineAbility.AcquireMethod for recipes learned along with the profession. */
const ACQUIRE_WITH_PROFESSION = '1';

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

/**
 * The skill level each recipe item asks for, by the recipe spell it teaches.
 * A recipe item has two on-use spells: a "learn spell" one, and the recipe itself.
 * Items named "Deprecated …" or "… OLD" are leftovers and are skipped.
 * @param {object} tables
 * @param {Record<string, string>[]} tables.items  ItemSparse
 * @param {Record<string, string>[]} tables.itemXEffects  ItemXItemEffect
 * @param {Record<string, string>[]} tables.itemEffects  ItemEffect
 * @param {Record<string, string>[]} tables.spellEffects  SpellEffect
 * @returns {Map<string, { skill: number, rank: number }[]>}  Recipe spell ID → required skill line and rank.
 */
export function itemLearnLevels({ items, itemXEffects, itemEffects, spellEffects }) {
  const effectSpell = new Map(itemEffects.map((e) => [e.ID, e.SpellID]));
  /** @type {Map<string, string[]>} */
  const itemSpells = new Map();
  for (const x of itemXEffects) {
    const spell = effectSpell.get(x.ItemEffectID);
    if (spell) itemSpells.set(x.ItemID, [...(itemSpells.get(x.ItemID) ?? []), spell]);
  }
  const learnSpells = new Set(spellEffects.filter((e) => e.Effect === EFFECT_LEARN_SPELL).map((e) => e.SpellID));

  /** @type {Map<string, { skill: number, rank: number }[]>} */
  const levels = new Map();
  for (const item of items) {
    const skill = Number(item.RequiredSkill);
    const rank = Number(item.RequiredSkillRank);
    if (!(skill > 0 && rank > 0)) continue;
    const name = item.Display_lang ?? '';
    if (/^Deprecated\b|\bOLD$/.test(name)) continue;
    const spells = itemSpells.get(item.ID) ?? [];
    if (!spells.some((s) => learnSpells.has(s))) continue;
    for (const spell of spells) {
      if (!learnSpells.has(spell)) levels.set(spell, [...(levels.get(spell) ?? []), { skill, rank }]);
    }
  }
  return levels;
}

/**
 * A recipe's orange level: the lowest level it can be learned at, if that's known and no higher than yellow.
 * (A few recipe items ask for more than the recipe's yellow; those recipes have no orange range.)
 * @param {number} yellow
 * @param {(number | undefined)[]} learnLevels  Candidate learn levels from each source.
 * @returns {number | undefined}
 */
export function orangeLevel(yellow, learnLevels) {
  const known = learnLevels.filter((l) => l !== undefined && Number.isInteger(l) && l >= 1);
  if (known.length === 0) return undefined;
  const orange = Math.min(...known);
  return orange <= yellow ? orange : undefined;
}

/** @returns {Promise<Map<number, number>>}  Spell ID → trainer learn level. */
async function trainerLevels() {
  const data = JSON.parse(await readFile(TRAINER_LEVELS, 'utf8'));
  if (!Array.isArray(data?.levels)) throw new Error(`${TRAINER_LEVELS.pathname}: unexpected format`);
  return new Map(data.levels.map((/** @type {{ id: number, learnedAt: number }} */ l) => [l.id, l.learnedAt]));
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

  const [abilities, spellNames, items, itemXEffects, itemEffects, spellEffects, trainer] = await Promise.all([
    table('SkillLineAbility', build),
    table('SpellName', build),
    table('ItemSparse', build),
    table('ItemXItemEffect', build),
    table('ItemEffect', build),
    table('SpellEffect', build),
    trainerLevels(),
  ]);
  const names = new Map(spellNames.map((r) => [r.ID, r.Name_lang]));
  const fromItems = itemLearnLevels({ items, itemXEffects, itemEffects, spellEffects });

  const skipped = { unnamed: 0, grayBelowYellow: 0, rankSpell: 0, duplicate: 0 };
  /** @typedef {{ id: number, name: string, profession: string, orange?: number, yellow: number, gray: number }} Recipe */
  /** @type {Map<string, Recipe>} */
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
    const id = Number(r.Spell);
    const orange = orangeLevel(yellow, [
      ...(fromItems.get(r.Spell) ?? []).filter((l) => l.skill === Number(r.SkillLine)).map((l) => l.rank),
      trainer.get(id),
      r.AcquireMethod === ACQUIRE_WITH_PROFESSION ? 1 : undefined,
    ]);
    const key = `${profession}|${name}|${yellow}|${gray}`;
    const seen = recipes.get(key);
    if (seen) {
      // Keep the lowest ID, and the lowest learn level any copy of it has.
      skipped.duplicate++;
      if (id < seen.id) seen.id = id;
      if (orange !== undefined && !(seen.orange !== undefined && seen.orange <= orange)) {
        recipes.set(key, { id: seen.id, name, profession, orange, yellow, gray });
      }
      continue;
    }
    recipes.set(key, orange === undefined ? { id, name, profession, yellow, gray }
      : { id, name, profession, orange, yellow, gray });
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
  // Most recipes are taught by an item or a trainer; far fewer orange levels means a table came back wrong.
  const withOrange = list.filter((r) => r.orange !== undefined).length;
  if (withOrange < list.length * 0.8) problems.push(`only ${withOrange} of ${list.length} recipes have an orange level`);
  if (problems.length) {
    console.error(`Sanity check failed, data not written:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }

  // One recipe per line keeps diffs readable when the data is refreshed.
  const json = `{\n  "product": "${PRODUCT}",\n  "build": ${JSON.stringify(build)},\n  "source": "${WAGO}",\n  "recipes": [\n${
    list.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`;
  await writeFile(OUT, json);

  console.log(`Wrote ${list.length} recipes: ${[...counts].map(([p, n]) => `${p} ${n}`).join(', ')}`);
  console.log(`Orange level known for ${withOrange} of ${list.length}`);
  console.log(`Skipped: ${Object.entries(skipped).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
