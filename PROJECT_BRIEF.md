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
- **No gold costs** (see Out of scope).
- **Free services only.**
- **Tech stack:** undecided until code iteration starts.

## Open questions
- **Data source for recipe levels.** Leading candidate: the Forever game client's own tables, via wago.tools
  (`SkillLineAbility`: `TrivialSkillLineRankLow` = yellow, `TrivialSkillLineRankHigh` = gray).
  Guide sites disagree with each other for Forever. The game server may override some client values,
  so check against in-game spot checks before relying on it.
- **Gathering nodes:** these aren't in the recipe tables, and Forever's yellow/gray rule for herbs and ore is unconfirmed.
- **Fishing, skinning, disenchanting:** each has its own rules, and some may not fit the yellow/gray formula at all.
