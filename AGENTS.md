# Agent instructions
Use these guidelines to inform decision-making and workflow.

## Project context
Read `PROJECT_BRIEF.md` at the start of each session. It's authoritative for scope and key decisions.
Ask before going against a key decision.

## Vibes
This is a hobby project and the stakes are low.
It's a small tool; keep it small. Build smart, but don't overcomplicate.
Design for usability and responsiveness.

## Game data
Forever has its own numbers. Don't reuse Classic Era values or guide-site figures without checking them against the source of record in `PROJECT_BRIEF.md`.
Flag any value you couldn't verify rather than presenting it as fact.

## Git workflow
`main` is live. Never commit directly to `main`.
Branch as `feature/<slug>` or `bug/<slug>` and open a PR to `main`.
If the PR resolves an issue, put `Closes #N` in the PR body.

## Documentation
Keep md files up to date as the project evolves; record new decisions in `PROJECT_BRIEF.md`.
Keep this file sparse.
