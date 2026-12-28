# agentic-coding-setup

A starting guide to coding agents: which tool, which mode, which setup. It is written for someone who can code but is new to agentic tooling, and is meant to be read on a phone in a couple of minutes.

The guide is independent and is not affiliated with Anthropic, OpenAI or Google.

## What is covered

| Tool | Status |
| :- | :- |
| Claude Code | Published |
| OpenAI Codex | Published |
| Google Antigravity | Published |

A separate page, "Running several agents", lists terminals for keeping several agents going at once: agterm, cmux, Herdr, Rex and tmux. They are not coding agents, so they have their own page and their own shorter set of fields.

## How it is built

A static site with no build step and no third-party scripts. The pages draw themselves from JSON data files with one small script.

```
site/
  index.html            home page: compares tools on the shared fields only
  claude-code/index.html  one short page per tool
  codex/index.html
  antigravity/index.html
  terminals/index.html  "Running several agents": terminals that host agents
  assets/site.css       look, light and dark themes
  assets/site.js        draws both kinds of page from the data
  data/tools.json       the list of tools
  data/claude-code.json one data file per tool
  data/codex.json
  data/antigravity.json
  data/terminals.json   the terminals, all in one file
tools/validate.mjs      checks the data files (run in CI before each deploy)
.github/workflows/pages.yml  publishes site/ to GitHub Pages
```

The pages load IBM Plex from Google Fonts, as the original single page did. That is a stylesheet, not a script, and the pages fall back to system fonts without it.

## Preview locally

The pages fetch their data, so open them through a local web server instead of as files:

```
python3 -m http.server --directory site 8000
```

Then open http://localhost:8000/.

## The data format

Each tool has one file in `site/data/`. Every option carries the same shared fields:

| Field | Meaning |
| :- | :- |
| `name` | The option's name |
| `level` | `start`, `next` or `advanced`: a suggested learning order inside this tool only |
| `runsOn` | `local` (your machine), `vendor-cloud`, `own-server`, or `varies` (depends where you run it) |
| `useWhen` | One plain line saying when the option is worth using |
| `source` | The official documentation page the entry came from |
| `checked` | The date it was checked, `YYYY-MM-DD` |

`runsOn` answers one question only: where the agent runs commands and edits files. It says nothing about how a vendor's cloud works, and it is not about what is sent to the model: every option sends the code it reads to the vendor's model. `level` must never be compared across tools.

Each option also has tool-specific fields under `details`, written in that vendor's own terms and shown under the option on the tool's page:

| Field | Shown as |
| :- | :- |
| `vendorTerm` | What the vendor calls it |
| `needs` | What it needs first |
| `reach` | What it can reach |
| `carriesOver` | What carries over from your local configuration |
| `comesBack` | How the work comes back |
| `cost` | What it costs against your plan |

Leave a field out when it does not apply or the documentation does not say. Do not fill one in to make the tools line up. Put anything that could not be confirmed in the option's `unverified` list, which is shown on the page. Extra documentation pages go in `sources`.

Text in the data files is plain text. Backticks mark `code`.

## Add a tool

1. Copy `site/data/claude-code.json` to `site/data/<tool-id>.json` and rewrite it from that tool's official documentation.
2. Copy `site/claude-code/` to `site/<tool-id>/`, then change the title, the description and `data-tool` in its `index.html`.
3. Add a line to `site/data/tools.json`.
4. Run `node tools/validate.mjs`.

The home page picks the new tool up from the data.

## Add a terminal

Terminals that host agents go in `site/data/terminals.json`, not in a file of their own. Add an entry to `tools` with `id`, `name`, `maker`, `what` (one or two plain sentences), `source`, `checked`, and whichever of these `details` fields its documentation covers:

| Field | Shown as |
| :- | :- |
| `platforms` | Where it runs |
| `cost` | Licence and price |
| `agents` | Which of this guide's agents its docs name |
| `status` | How it knows an agent needs you |
| `keeps` | What survives closing it or a restart |
| `remote` | Other machines |
| `control` | How an agent can drive it |
| `also` | Also |

`unverified` and `sources` work as they do for a tool. The page sorts the terminals alphabetically and does not rank them. Then run `node tools/validate.mjs`.

## Rules for the content

- Nothing is written from memory. Every entry cites the official page it came from and the date it was checked.
- Each tool is described in the same neutral tone, with no ranking between vendors. The same goes for the terminals.
- The home page compares tools only on the shared fields.
- The safety-boundary section lists options without recommending one.
- The published site is public, so nothing about anyone's own machines or setup goes into the content.

## Publishing

`.github/workflows/pages.yml` publishes `site/` on every push to `main`, once GitHub Pages is enabled for the repository with **GitHub Actions** as the source (**Settings > Pages > Build and deployment > Source**). On pull requests it only checks the data files.
