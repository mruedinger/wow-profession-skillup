# WoW Profession Skillup

WoW Profession Skillup calculates the chance of a skill-up and the average attempts
needed to gain each profession level in World of Warcraft: Forever.

**Live site:** https://mruedinger.github.io/wow-profession-skillup/

## How it works

Every recipe and gathering node has a **yellow** level, where skill-ups start getting
less likely, and a **gray** level, where they stop. Between the two, the chance of a
skill-up at your current level is:

```
chance = (gray - current) / (gray - yellow)
average attempts = 1 / chance
```

At the yellow level a skill-up is guaranteed. The chance drops linearly to zero at gray.
The game shows a recipe as green once the chance is 50% or less. That's only a visual
cue; it doesn't change the formula. Below yellow, from where you learn the recipe, the recipe
is **orange** and every craft is a skill-up.

If you have points in the **Working Overtime** Legacy perk, set them and the chance is multiplied
by 1.04 per point (×1.2 at 5/5), up to 100%. The multiplier is what players have measured, not an
official formula. The perk doesn't change where a recipe turns green or gray.

Search for a recipe to fill in its orange, yellow and gray levels, or type them in yourself.
The calculator lists every skill level from orange (or yellow) to gray, with the chance of a
skill-up, the average attempts needed, and a running total.
Add your current level to see only what's left from there, and a target level to stop short of gray.

With a recipe selected, it also totals the materials: the recipe's own reagents, or everything
traced back to raw materials (bolts to cloth, bars to ore) along with the crafts that takes.
Leather and elemental essences count as raw materials, even though recipes can convert between them.

Recipe levels and reagents come from Forever's own game client data, via [wago.tools](https://wago.tools).
Forever's client data doesn't say what level a trainer teaches a recipe at, so those
come from [Wowhead](https://www.wowhead.com/forever).

## Status

The calculator, the orange range, current and target levels, the Working Overtime perk, recipe search and materials all work.
The project's scope and decisions are in [PROJECT_BRIEF.md](PROJECT_BRIEF.md).

## Development

No build step: the repo root is the site. Serve it locally with any static server, e.g.
`python3 -m http.server`, and run the tests with `node --test`.

`node scripts/build-data.mjs` rebuilds `data/recipes.json` from the latest Forever build
(or pass a build number, e.g. `1.60.1.71346`). It reads trainer learn levels from
`data/trainer-levels.json`, which `scripts/import-trainer-levels.mjs` builds from Wowhead
lists saved in a browser; its header has the steps.

## License

[MIT](LICENSE). The bundled Cinzel and Alegreya Sans fonts are under the
[SIL Open Font License](fonts/OFL-cinzel.txt). World of Warcraft is a trademark of Blizzard Entertainment. This
project is a fan-made tool and isn't affiliated with or endorsed by Blizzard.
