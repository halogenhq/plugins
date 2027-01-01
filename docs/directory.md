# How the directory is built

For maintainers. [halogenhq.dev/plugins](https://halogenhq.dev/plugins) is built from the `directory` branch, which the `publish` workflow writes from this repository and the registries.

## Files

| Path | Contents |
|---|---|
| `listings/<id>/` | Each listing's `listing.toml`, its screenshots and its cover, if it has one |
| `authors/<login>/` | Each author's `author.toml` and avatar |
| `advisories.toml` | Security advisories, which `halogen:doctor --advisories` reads from `main` |
| `built-in.toml` | What Halogen has built in, which the directory lists beside the plugins |
| `schema/` | The JSON Schemas of these files, of `index.json` and of `checks.json` |
| `src/`, `test/` | The checks and the publisher |
| `fixtures/` | The applications that a plugin, a theme and an icon set are checked in |
| `tools/cover/` | The template of the covers |

## Work on the checks

The code is TypeScript that Node runs without a build:

```shell
npm ci
npm test              # the unit tests, on recorded answers of the registries, which need composer too
npm run check         # the listings, the authors, the advisories and built-in.toml, offline
npm run types:check
npm run format
```

`test/` reads the examples in `CONTRIBUTING.md`, in their order.

To write the bundle into `bundle/`, run `PREVIOUS=previous OUTPUT=bundle node src/bin/publish.ts`, with a checkout of the `directory` branch in `previous/` if you have one. `GITHUB_TOKEN` raises GitHub's limits.

`node tools/cover/forge.ts` writes the covers of Halogen's own listings from the public demo.

## Workflows

| Workflow | Runs on | Does |
|---|---|---|
| `listing` | A pull request, with `main`'s code | Checks the files, the images, the names, the registries and the owners |
| `build` | A pull request | Runs `compatibility` on the latest release of each package that it lists, or on its kit's starter |
| `compatibility` | A call | [Checks one package](checks.md) |
| `checks` | Each night, and by hand | Runs `compatibility` on what is due, and records the results |
| `publish` | `main`, each day, after `checks`, and by hand | Writes the bundle to the `directory` branch, if something changed |
| `ci` | A pull request and `main` | Tests the checks and the publisher, and audits the workflows |
| `unlisted` | Each Monday | Keeps an issue with the packages that depend on Halogen and have no listing |

Plugins call `compatibility` at the tag `v2`. Move the tag with each change that a caller doesn't notice.

## The nightly checks

`checks` runs each listing's latest release in each language, on each Halogen and Laravel release [that it allows](checks.md#which-versions-it-runs-on) and on SQLite, PostgreSQL 19, MySQL 9.7 and MariaDB 12.3. It runs a combination that has no result yet, or whose result is over a week old. One night holds 256 combinations. The oldest go first.

It records each result in `checks.json`, with a link to the job. A package that isn't public isn't checked.

## The bundle

| Path | Contents |
|---|---|
| `index.json` | The listings, authors, built-in features and advisories. `index.schema.json` beside it describes it |
| `media/<id>/` | Each listing's screenshots and cover |
| `authors/<login>/avatar.*` | Each author's avatar, or GitHub's |
| `readmes/<id>/<language>.md` | The README of the latest release in each language: from the crate, the module's zip, the Composer package's repository or a kit's. In PHP, `php/README.md` goes before `README.md` |
| `changelogs/<id>.md` | `CHANGELOG.md` at the commit of the latest release |
| `checks.json` | Every result of the nightly checks |

- **Numbers** are GitHub's stars, crates.io's downloads in the last 90 days, pkg.go.dev's importers and Packagist's installs in the last 30 days. Each has the day it was read, `as_of`.
- **A source that fails** keeps its last value, and the run warns about it.
- **An image without a dark variant** has the light file's path in `dark`. A listing without a cover has its first desktop screenshot as `cover`.
- **Official** means that the `halogenhq` team owns every crate on crates.io, that every module is under `github.com/halogenhq/` or `halogenhq.dev/`, and that every Composer package is under `halogen/`.
- **Labels** are Abandoned, Archived, Yanked, Advisory (on the latest release), and Possibly unmaintained (no release across two of Halogen's minors).
- **The day it was listed** is when its `listing.toml` reached `main`.
