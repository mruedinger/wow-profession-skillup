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
cue; it doesn't change the formula.

Enter a yellow and gray level and the calculator lists every skill level in between,
with the chance of a skill-up, the average attempts needed, and a running total.
Add your current level to see only what's left from there to gray.

## Status

The yellow/gray calculator works. Item search, materials, and other skill sources are
still to come. The project's scope and decisions are in [PROJECT_BRIEF.md](PROJECT_BRIEF.md).

## Development

No build step: the repo root is the site. Serve it locally with any static server, e.g.
`python3 -m http.server`, and run the tests with `node --test`.

## License

[MIT](LICENSE). The bundled Cinzel and Alegreya Sans fonts are under the
[SIL Open Font License](fonts/OFL-cinzel.txt). World of Warcraft is a trademark of Blizzard Entertainment. This
project is a fan-made tool and isn't affiliated with or endorsed by Blizzard.
