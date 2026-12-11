# WoW Profession Skillup — Project Brief

## File usage
Primary project context and decision record. Update it as decisions are made or intent is clarified.
Agent workflow lives in `AGENTS.md`.

## Vision
A simple calculator that takes the guesswork out of leveling professions in World of Warcraft: Forever:
how likely a skill-up is at each level, and how many crafts or gathers it takes on average.

## Users and usage
- Built for personal use, shared publicly with other Forever players.
- No accounts and no user data; everything is read-only.
- Used in short bursts alongside the game, so it should be fast, glanceable, and work on a phone.

## Formula
With yellow level `y`, gray level `g`, and current level `c`:
- Skill-up chance: `p = (g - c) / (g - y)`
- Average attempts: `1 / p`
- Green (`p <= 50%`) is a display cue only; it doesn't affect the math.
- Below yellow (orange) a skill-up is always guaranteed, so it doesn't need calculating.

## Features
- **Calculator (MVP):** enter yellow and gray; get a table of each level from `y` to `g` with chance and average attempts.
- **Current/target skill (optional):** limit the table and totals to the range you actually need.
  Current level is built; a target level is still to come.
- **Raw materials:** total materials needed for a range, from per-craft reagents × expected attempts.
- **Item search:** find a crafted item, herb, or ore and fill in its levels automatically.
- **Other skill sources:** fishing, skinning, disenchanting, and others that don't map to a single item or node.

## Out of scope
- Gold/silver costs. Prices vary too much and need live auction house data; addons like Auctionator already do this.
- Variance or worst-case stats. Considered and judged to be clutter.
- Game versions other than Forever, for now.

## Key decisions
- **Forever only** for now.
- **Hosting:** GitHub Pages. Static files only: no backend, no secrets, no runtime calls to third-party sites. Any game data is bundled with the site.
- **Branching:** `main` is live. Work happens on feature branches merged by PR.
  Exception: the automated data refresh commits data-only changes directly to `main`.
- **No gold costs** (see Out of scope).
- **Free services only.**
- **Tech stack:**
  - **No build step.** The repo is the site; Pages serves it straight from `main`. Nothing to compile or deploy.
  - **Site location:** the repo root, deployed by Pages' built-in branch deploy on every push to `main`.
    `.nojekyll` makes Pages serve files as they are, without running them through Jekyll.
    Live at https://mruedinger.github.io/wow-profession-skillup/.
  - **Frontend:** plain HTML, CSS, and JavaScript using native ES modules, with no framework and no runtime dependencies.
    The UI is a form, a table, and a search box, and plain JS handles all three.
  - **Game data:** JSON files in the repo, loaded from the site itself. A few thousand recipes is small enough to ship whole.
  - **Search:** filter the data in memory in plain JS. It's instant at this size, so a library would be dead weight.
  - **Data refresh:** a Node script, run by a scheduled GitHub Actions workflow (weekly, and on demand).
    It's fully automatic: if the data has changed and passes basic sanity checks, the workflow commits it to `main`.
    If a check fails, the run fails and the current data stays live. Nobody reviews the change, which is fine at these stakes.
  - **Tests:** Node's built-in runner (`node --test`), covering the basic calculator math and its edge cases.
    It needs no packages, and a GitHub Actions workflow runs it on every PR.
  - **Type checking (optional):** add `// @ts-check` and JSDoc comments where they help. Editors flag mistakes and nothing gets compiled.
- **Calculator display:**
  - Rows run from yellow (or the current level, if given) to gray inclusive: yellow (`p > 50%`), green (`p <= 50%`), gray (0%).
    Bands always come from the full yellow-to-gray range, so a current level doesn't move where green starts.
  - **Current level** is optional. Blank shows the full range; a level from yellow to gray starts the table there.
    Anything else (below yellow, above gray, not a whole number) shows the full range with a message saying why.
  - A **running total** column shows average attempts so far, rounded the same way as the totals (each band rounded up, then summed),
    so its last value always equals the overall total.
  - Chance shows as a whole percent when exact, otherwise one decimal; per-level attempts show two decimals.
  - Totals are rounded up per band (yellow, green), and the overall total is their sum, so the numbers always add up.
  - Inputs accept whole numbers from 1 to 999. The 999 cap only guards against typos; it isn't Forever's skill cap.
  - The last inputs, current level included, are kept in `localStorage`.
- **Look:** a dark, framed panel styled after the in-game profession window, with WoW's yellow/green/gray difficulty colours.
  Dark only; there's no light theme. Fonts are Cinzel (headings, figures) and Alegreya Sans (text), bundled in `fonts/`
  under the SIL Open Font License so the page makes no third-party requests.
- **Icon and link previews:** `icon.svg` (yellow, green and gray bars stepping down, on the dark panel with a gold frame)
  is the favicon. `apple-touch-icon.png` is a 180×180 render of it for iOS, made once with ImageMagick and committed.
  Shared links get text-only Open Graph tags (title, description), with no preview image for now.
  `theme-color` is the frame gold rather than bright yellow, because it tints mobile browser bars as well as Discord's embed stripe.
- **Manual input works without data.** The yellow/gray calculator must never depend on the bundled data.
  Data loads separately; if it fails to load or parse, only search turns off and shows a short message.
  A bad data refresh must leave the tool usable.

## Open questions
- **Data source for recipe levels.** Leading candidate: the Forever game client's own tables, via wago.tools
  (`SkillLineAbility`: `TrivialSkillLineRankLow` = yellow, `TrivialSkillLineRankHigh` = gray).
  Guide sites disagree with each other for Forever. The game server may override some client values,
  so check against in-game spot checks before relying on it.
- **Gathering nodes:** these aren't in the recipe tables, and Forever's yellow/gray rule for herbs and ore is unconfirmed.
- **Fishing, skinning, disenchanting:** each has its own rules, and some may not fit the yellow/gray formula at all.
- **Automated refresh mechanics (unverified):** whether wago.tools has Forever builds at a stable URL a script can download,
  and whether a commit made with the workflow's built-in token (`GITHUB_TOKEN`) triggers a Pages rebuild when Pages serves from the branch.
  If it doesn't, the workflow can start the Pages build itself.
