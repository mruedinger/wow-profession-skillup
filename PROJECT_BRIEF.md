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
- Below yellow (orange) a skill-up is guaranteed: each orange level is one attempt. The orange range runs from
  the level a recipe is learned at up to yellow, and is shown so material counts cover a recipe's whole life.
- Some recipes have yellow equal to gray (e.g. Smelt Steel 165/165): orange until that level, then gray.
  Smelt Steel is also learned at 165 (Wowhead shows 165 for every colour), so it never gives a skill-up;
  the calculator says so in a note.
- **Working Overtime** (Legacy perk, 0 to 5 points): `p = min(1, base × (1 + 0.04 × points))` for yellow and green levels.
  Orange stays 100% and gray 0%.
  - **Values (confirmed):** 4/8/12/16/20%, from Forever's client data (spell 1225451, curve 97508, build 1.60.1.71346).
  - **Multiplicative (player-tested, not official):** in [408 logged crafts at 5/5](https://github.com/cjber/skillup-forever/issues/741),
    183 gave a skill-up. ×1.2 predicts 176, +20 points predicts 228, and no effect predicts 148.
    It's one character on one build, and ranks 1–4 are untested.
  - **Bands don't move:** yellow, green and gray come from the base chance, so they still match recipe colours in game,
    and yellow levels that reach 100% stay yellow. This assumes the perk doesn't change in-game colours, which hasn't
    been checked; revisit it if a check in game shows that it does.
  - The 100% cap is checked in whole numbers (`left × (100 + 4 × points) >= 100 × span`), so band-edge levels
    aren't thrown off by float rounding, and 0 points gives exactly the base numbers.

## Features
- **Calculator (MVP):** enter yellow and gray; get a table of each level from `y` to `g` with chance and average attempts.
- **Current/target skill (optional):** limit the table and totals to the range you actually need. Built (#19).
- **Orange range:** levels from where a recipe is learned up to yellow, each a guaranteed skill-up. Built (#14).
- **Working Overtime perk:** pick 0–5 points to include the perk's skill-up bonus. Built (#17).
- **Materials:** what a recipe needs for the range on screen, as its own reagents or traced back to raw materials. Built (#12).
- **Recipe search:** find a recipe by name and fill in its yellow and gray levels. Built (#11).
  Covers every crafting profession (Alchemy, Blacksmithing, Cooking, Enchanting, Engineering, First Aid,
  Leatherworking, Tailoring, and Mining's smelting), plus Disenchant.

## Out of scope
- Gold/silver costs. Prices vary too much and need live auction house data; addons like Auctionator already do this.
- Variance or worst-case stats. Considered and judged to be clutter.
- Game versions other than Forever, for now.
- **Skinning and fishing.** Dropped from the project.
- **Gathering nodes (herbs, ore) in search.** Forever's client data has the required skill for each herb and ore lock,
  but no node names (those live on the server), and the yellow/gray rule for nodes isn't in the data.
  Search is most useful for crafting; anyone who knows a node's yellow and gray can type them in by hand.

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
    The script, `scripts/build-data.mjs`, exists and was run by hand for the first copy; scheduling it is #13.
    It's fully automatic: if the data has changed and passes basic sanity checks, the workflow commits it to `main`.
    If a check fails, the run fails and the current data stays live. Nobody reviews the change, which is fine at these stakes.
  - **Tests:** Node's built-in runner (`node --test`), covering the basic calculator math and its edge cases.
    It needs no packages, and a GitHub Actions workflow runs it on every PR.
  - **Type checking (optional):** add `// @ts-check` and JSDoc comments where they help. Editors flag mistakes and nothing gets compiled.
- **Calculator display:**
  - Rows run from the start level to gray (or the target) inclusive: orange (below yellow, 100%), yellow (`p > 50%`), green (`p <= 50%`), gray (0%).
    Bands always come from the full yellow-to-gray range, so a current level doesn't move where green starts.
  - **Orange level** is optional: the level the recipe is learned at. Picking a recipe fills it from the data, or clears it
    when the data has none; it can be typed by hand. Blank means unknown, and the table starts at yellow as before.
    Anything not a whole number from 1 to yellow is ignored with a message. Orange equal to yellow means no orange levels.
  - **Current level** is optional. Blank starts the table at orange (or yellow, if orange is blank); any level up to gray
    starts it there, including below yellow, which counts those levels as orange. Below a known orange level,
    past gray, or not a whole number shows the full range with a message saying why.
  - **Target level** is optional, to the right of current. Blank runs the table to gray. A target above the start level
    and up to gray ends the table there; at or below the start, or not a whole number, is ignored with a message.
    A target past gray runs to gray with a plain note, not an error, because the target is the player's goal and stays set
    while they look through recipes that go gray sooner. Picking a recipe keeps it, like the current level.
  - The **last row** (gray, or the target) is where you stop, not a level you craft at, so its attempts and running total
    show "—". A target row's chance is "—" too, since it would only apply to the level after; it keeps its band colour,
    which shows what colour the recipe is at the target. To see numbers for crafting at the target, raise it by one.
  - A **running total** column shows average attempts so far, rounded the same way as the totals (each band rounded up, then summed),
    so its last value always equals the overall total.
  - Chance shows as a whole percent when exact, otherwise one decimal; per-level attempts show two decimals.
  - Totals are rounded up per band (yellow, green), and the overall total is their sum with the orange count (already whole),
    so the numbers always add up. The orange count only shows when the table has orange levels.
  - Inputs accept whole numbers from 1 to 999. The 999 cap only guards against typos; it isn't Forever's skill cap.
    Gray may equal yellow (see Formula), but not be below it.
  - The last inputs, orange, current and target levels and Working Overtime points included, are kept in `localStorage`.
  - The level fields sit in one row: the recipe's (orange, yellow, gray), then the player's (current, target, perk).
    When they don't fit (phones), they wrap into those two groups, never anywhere else.
  - The **headline total** sits below the fields, centred, so its label can change length without moving them.
  - **Working Overtime** is a talent-style button after Target, modelled on Wowhead's Legacy calculator: an icon with
    a rank badge (0/5), gray at 0 and green-framed with points. Click adds a point and right-click removes one,
    stopping at 5/5 and 0 like Wowhead. Touch screens have no right-click, so a long press removes a point there.
    Arrow keys step up and down. Hovering (with a
    mouse) or keyboard focus shows a tooltip with the rank, its effect, the next rank and how to change it.
    The icon is an original SVG clock, not Blizzard's icon art, so the site bundles no game assets.
    With points set, the headline reads "Avg. attempts to gray · Working Overtime +20%" and the Chance column header
    "Chance +20%", so it's clear the numbers include the bonus. Points belong to the character, so picking a recipe keeps them.
- **Look:** a dark, framed panel styled after the in-game profession window, with WoW's orange/yellow/green/gray difficulty colours
  (orange is the in-game `#ff8040`).
  Dark only; there's no light theme. Fonts are Cinzel (headings, figures) and Alegreya Sans (text), bundled in `fonts/`
  under the SIL Open Font License so the page makes no third-party requests.
- **Icon and link previews:** `icon.svg` (yellow, green and gray bars stepping down, on the dark panel with a gold frame)
  is the favicon. `apple-touch-icon.png` is a 180×180 render of it for iOS, made once with ImageMagick and committed.
  Shared links get text-only Open Graph tags (title, description), with no preview image for now.
  `theme-color` is the frame gold rather than bright yellow, because it tints mobile browser bars as well as Discord's embed stripe.
- **Game data (source of record):** Forever's own client tables, from wago.tools (product `wowf`).
  `SkillLineAbility.TrivialSkillLineRankLow` is yellow and `TrivialSkillLineRankHigh` is gray; names come from `SpellName`.
  `scripts/build-data.mjs` downloads the latest build and writes `data/recipes.json`, one recipe per line, with the build number.
  It keeps the nine crafting skill lines and drops rows with no gray level, profession rank spells (e.g. "Mining" 100/125),
  spells with no name (ones Forever removed, such as the original healing potions), and exact duplicates.
  Forever differs a lot from Classic Era: about 950 recipes are new and about 600 have different levels.
  Some Forever-only recipes may not be in the live game yet; the client data can't tell.
  Verification: three recipes per profession matched Wowhead's Forever data, and several differ from Classic and Retail there.
  Wowhead is datamined from the same client, so this confirms the extraction, not that the server uses the same values.
  The game never shows the numbers, but recipe colours come from the server's values. When a recipe's colour in game
  doesn't match the tool's band at the same skill level, especially at a band edge, that points to a server override.
  This is checked opportunistically, for whichever professions and levels are at hand.
- **Orange (learn) levels:** each recipe's orange level is the lowest of these that it has, kept only when it's no higher than yellow
  (a few recipe items ask for more than the recipe's yellow; those recipes get no orange level):
  - **Recipe items** (client data): `ItemSparse.RequiredSkillRank` of the item that teaches the recipe. The item's on-use spells,
    via `ItemXItemEffect` and `ItemEffect`, are a "learn spell" (`SpellEffect.Effect` 36) and the recipe itself.
    Items named "Deprecated …" or "… OLD" are skipped. Westfall Stew (75) matches Wowhead.
  - **Trainers** (Wowhead): trainer lists are sent by the server, so the client data doesn't have them, and capturing them
    in game isn't practical (a trainer only lists its own level range, only for a profession you have, and some are hard to reach).
    `data/trainer-levels.json` holds Wowhead's "learned at" level for every Forever trainer recipe. This is a deliberate exception
    to the client-data rule: Wowhead records it from players' game clients. Its yellow and gray agree with the client data for
    every recipe but a handful of oddities, and Copper Chain Pants (15) and Coarse Sharpening Stone (40) were checked at a trainer in game.
    Wowhead blocks scripted requests, so the file is refreshed by hand: dump Wowhead's lists in a browser and run
    `scripts/import-trainer-levels.mjs` (steps in its header). The weekly refresh only reads the committed file.
  - **Learned with the profession** (client data): `SkillLineAbility.AcquireMethod` 1, orange from 1 (e.g. Bolt of Linen Cloth).
  - Not used: `SkillLineAbility.MinSkillLineRank`. It's 1 for almost every recipe, and the few early Blacksmithing values
    disagree with the trainer in game.
  - Coverage: about 91% of recipes. The rest, mostly endgame or new Forever recipes, can have orange typed in by hand.
    The data build fails if fewer than 80% have one, so a bad table download can't quietly drop them.
- **Reagents** (client data): `SpellReagents` for what a craft uses, `ItemSparse` for item names. When duplicate recipes are
  merged, the reagents are those of the lowest ID, which is the one kept.
  About 20 reagents have no name in the client data, nearly all in recipes with no known way to learn them;
  they show as "Unknown item #…" unless someone reports one.
- **Which recipe makes a reagent:** the `crafted` list in `data/recipes.json`, built from `SpellEffect` (24, "create item").
  - Transmutes are only used when nothing else makes the item, so gold and truesilver bars are smelted.
  - Leather grades and essences count as raw materials. Each leather grade can be made from the one below
    (1 Rugged Leather is 2,160 Ruined Leather Scraps), and the essence transmutes form a loop.
    The list is `TREAT_AS_RAW` in the build script; the build fails if any other loop turns up.
  - **Yield** (how many one craft makes) is only kept for these reagents, because it only affects how many intermediates to craft.
    It never affects skill-ups, which come from each craft. A yield of 0 in the data is read as 1 (assumed, not checked in game),
    and random yields (some explosives) use the average.
- **Disenchanting** is one entry, Disenchant, yellow 20 and gray 60, from the same table. Checked in game.
- **Recipe search:** matches every word of the query against the name or profession, ignoring case and punctuation.
  Names starting with the query rank first. Results show profession and orange/yellow/gray, so duplicate names can be told apart.
  Picking one fills orange, yellow and gray and keeps the current level. The selection shows its profession and is kept
  in `localStorage`; editing yellow or gray by hand clears it (editing orange doesn't, so a missing one can be typed in).
- **Materials section:** sits above the level table and only shows with a recipe selected, reagents known, and skill-ups to gain.
  - A switch picks **Reagents** or **Raw materials**; it's hidden when no reagent is crafted, and the choice is remembered.
  - **To green** is everything needed to stop once the recipe turns green (orange + yellow attempts); **To gray** is the whole range.
    They're running totals rather than per-band amounts because whole-craft rounding means per-band amounts wouldn't add up.
    "To green" is left out when the range starts in green or has no green levels before its end.
    With a target short of gray, "To gray" becomes "To <target>", and the headline names the target the same way.
  - Totals use the attempts on screen, so anything that changes those carries through.
  - Raw materials also lists the crafts along the way, in crafting order. Each intermediate's need is added up across
    the whole recipe, then rounded up to whole crafts.
  - Both views have an **Each** column (per craft of the recipe). In the raw view it isn't rounded, so it can be a fraction
    when an intermediate makes more than one per craft (15 Bronze Bars at 2 per craft is 7.5 Copper Ore); fractions show
    to two decimals. The totals are whole crafts, so they can be a little more than Each × attempts.
- **Manual input works without data.** The yellow/gray calculator must never depend on the bundled data.
  Data loads separately; if it fails to load or parse, only search (and materials) turns off and shows a short message.
  A bad data refresh must leave the tool usable.

## Open questions
- **Automated refresh mechanics:** wago.tools lists Forever builds at `/api/builds` (product `wowf`) and serves tables at
  `/db2/<table>/csv?build=<version>`, which the data script uses. Still unverified: whether a commit made with the workflow's
  built-in token (`GITHUB_TOKEN`) triggers a Pages rebuild when Pages serves from the branch.
  If it doesn't, the workflow can start the Pages build itself.
