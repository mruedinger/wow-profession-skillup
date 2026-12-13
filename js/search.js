// @ts-check
// Recipe search. No DOM here, so Node's test runner can import it directly.

/**
 * @typedef {object} Recipe
 * @property {number} id  Spell ID in Forever's client data.
 * @property {string} name
 * @property {string} profession
 * @property {number} [orange]  Level it's learned at, when known; never above yellow.
 * @property {number} yellow
 * @property {number} gray
 * @property {import('./materials.js').Reagents} [reagents]  What one craft uses.
 */

/** @typedef {Recipe & { key: string, nameKey: string }} IndexedRecipe */

/**
 * Lowercase, accents and apostrophes dropped, anything else non-alphanumeric as a single space:
 * "Lil' Smoky" → "lil smoky", "Enchant Bracer - Minor Health" → "enchant bracer minor health".
 * @param {string} text
 */
export function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Precomputes search keys once, so each keystroke only compares strings.
 * @param {Recipe[]} recipes
 * @returns {IndexedRecipe[]}
 */
export function buildIndex(recipes) {
  return recipes.map((r) => {
    const nameKey = normalize(r.name);
    return { ...r, nameKey, key: ` ${nameKey} ${normalize(r.profession)}` };
  });
}

/**
 * Every word of the query must appear in the name or profession, ignoring case.
 * Names that start with the query come first, then names where every word starts a word,
 * then the rest; ties sort by name, profession, then yellow level.
 * @param {IndexedRecipe[]} index
 * @param {string} query
 * @param {number} [limit]
 * @returns {{ results: IndexedRecipe[], total: number }}
 */
export function search(index, query, limit = 30) {
  const q = normalize(query);
  if (q === '') return { results: [], total: 0 };
  const words = q.split(' ');

  /** @type {{ r: IndexedRecipe, rank: number }[]} */
  const hits = [];
  for (const r of index) {
    if (!words.every((w) => r.key.includes(w))) continue;
    const rank = r.nameKey.startsWith(q) ? 0 : words.every((w) => r.key.includes(` ${w}`)) ? 1 : 2;
    hits.push({ r, rank });
  }
  hits.sort((a, b) => a.rank - b.rank
    || a.r.name.localeCompare(b.r.name)
    || a.r.profession.localeCompare(b.r.profession)
    || a.r.yellow - b.r.yellow);
  return { results: hits.slice(0, limit).map((h) => h.r), total: hits.length };
}
