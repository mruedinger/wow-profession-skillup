// @ts-check
// Builds data/trainer-levels.json, the level each trainer recipe is learned at, from Wowhead dumps.
//
// Forever's client data has no trainer lists (the server sends them), so trainer learn levels
// come from Wowhead. Wowhead blocks scripted requests, so the dumps are taken in a browser:
// open each list below, then run this in the page's console and save what it copies as a .json file.
//
//   https://www.wowhead.com/forever/spells/professions?filter=9;8;0       (learned from a trainer)
//   https://www.wowhead.com/forever/spells/secondary-skills?filter=9;8;0
//
//   copy(JSON.stringify(g_listviews.spells.data.map((r) => [r.id, r.learnedat ?? null, r.colors ?? null, r.name])))
//
// Check the list shows every result ("1 - 50 of N" with N under 1,000), or Wowhead has cut it off.
//
//   node scripts/import-trainer-levels.mjs professions.json secondary-skills.json

import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../data/trainer-levels.json', import.meta.url);

/**
 * Keeps recipe rows: drops profession rank spells, which have no colours and learn at 9999.
 * @param {unknown[]} rows  Dumped rows: [spell ID, learned at, colours, name].
 * @returns {{ id: number, name: string, learnedAt: number }[]}
 */
export function trainerLevels(rows) {
  /** @type {Map<number, { id: number, name: string, learnedAt: number }>} */
  const byId = new Map();
  for (const row of rows) {
    if (!Array.isArray(row)) throw new Error(`Unexpected row: ${JSON.stringify(row)}`);
    const [id, learnedAt, colors, name] = row;
    if (!Number.isInteger(id) || typeof name !== 'string') throw new Error(`Unexpected row: ${JSON.stringify(row)}`);
    if (!Array.isArray(colors) || !Number.isInteger(learnedAt) || learnedAt < 1 || learnedAt > 999) continue;
    const seen = byId.get(id);
    if (!seen || learnedAt < seen.learnedAt) byId.set(id, { id, name, learnedAt });
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

async function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error('Usage: node scripts/import-trainer-levels.mjs <dump.json>...');
    process.exit(1);
  }
  const rows = (await Promise.all(files.map(async (f) => JSON.parse(await readFile(f, 'utf8'))))).flat();
  const levels = trainerLevels(rows);
  if (levels.length < 300) {
    console.error(`Only ${levels.length} trainer recipes; is a dump missing or cut off? Nothing written.`);
    process.exit(1);
  }
  const retrieved = new Date().toISOString().slice(0, 10);
  // One recipe per line keeps diffs readable.
  const json = `{\n  "source": "https://www.wowhead.com/forever",\n  "retrieved": "${retrieved}",\n  "levels": [\n${
    levels.map((l) => `    ${JSON.stringify(l)}`).join(',\n')}\n  ]\n}\n`;
  await writeFile(OUT, json);
  console.log(`Wrote ${levels.length} trainer learn levels.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
