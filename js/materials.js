// @ts-check
// Material totals for a recipe. No DOM here, so Node's test runner can import it directly.

/** @typedef {[item: number, count: number][]} Reagents  Item IDs and how many one craft uses. */

/**
 * How to make an item that other recipes use. Items without an entry are raw materials.
 * @typedef {object} Source
 * @property {number} makes  How many one craft makes.
 * @property {Reagents} reagents
 */

/** @typedef {{ crafts: Map<number, number>, raw: Map<number, number> }} Breakdown */

/**
 * Traces reagents back to raw materials for a number of crafts of the recipe.
 * Each intermediate's need is added up across the whole recipe before rounding up to whole crafts,
 * so two reagents that share an intermediate don't each round up.
 * @param {Reagents} reagents
 * @param {number} attempts  Crafts of the recipe itself.
 * @param {Map<number, Source>} sources  Must not contain a loop; the data build checks for that.
 * @param {{ whole?: boolean }} [options]  whole: false skips rounding to whole crafts, for amounts per craft
 *   (3 Bronze Bars at 2 per craft is 1.5 crafts, so 1.5 Copper Ore).
 * @returns {Breakdown}  Item → times to craft it, in the order you'd craft them; and raw item → count.
 */
export function breakdown(reagents, attempts, sources, { whole = true } = {}) {
  /** @type {Map<number, number>} Item → how many are needed. Filled in recipe order, so rows follow it. */
  const need = new Map();
  /** @type {number[]} Crafted items, each after everything it's made from. */
  const order = [];

  /** @param {Reagents} list */
  const visit = (list) => {
    for (const [item] of list) {
      if (need.has(item)) continue;
      need.set(item, 0);
      const source = sources.get(item);
      if (source) { visit(source.reagents); order.push(item); }
    }
  };
  visit(reagents);

  /** @param {Reagents} list @param {number} times */
  const add = (list, times) => {
    for (const [item, count] of list) need.set(item, /** @type {number} */ (need.get(item)) + count * times);
  };
  add(reagents, attempts);

  // Backwards, so an item's need is complete before it's turned into crafts.
  /** @type {[number, number][]} */
  const crafts = [];
  for (const item of [...order].reverse()) {
    const source = /** @type {Source} */ (sources.get(item));
    const exact = /** @type {number} */ (need.get(item)) / source.makes;
    const times = whole ? Math.ceil(exact) : exact;
    crafts.unshift([item, times]);
    add(source.reagents, times);
  }
  return {
    crafts: new Map(crafts),
    raw: new Map([...need].filter(([item]) => !sources.has(item))),
  };
}
