# Halogen plugins

The index of the plugins, themes, icon sets and kits for [Halogen](https://halogenhq.dev), open-source admin panels for Laravel. It also holds the checks that every listing passes, in Rust, Go and PHP, and the bundle that the directory on [halogenhq.dev/plugins](https://halogenhq.dev/plugins) is built from. The directory opens to outside authors with Halogen 0.5.0.

| Path | Contents |
|---|---|
| `listings/<id>/` | Each listing's `listing.toml`, its cover and its screenshots |
| `authors/<login>/` | Each author's `author.toml`, and their avatar if they have one |
| `advisories.toml` | Security advisories, which `halogen:doctor --advisories` reads from `main` |
| `built-in.toml` | What Halogen's core ships, which the directory lists beside the plugins so that nobody rebuilds it |
| `schema/` | The JSON Schemas of these files, of the bundle's `index.json` and of `checks.json` |
| `src/`, `test/` | The checks, the directory's own runs of them and the publisher |
| `fixtures/` | The applications that a plugin, a theme and an icon set are checked in |
| `tools/cover/` | The template of the covers, and the script that draws Halogen's own from The Forge |

[CONTRIBUTING.md](CONTRIBUTING.md) says how to list a plugin, what the images are, what a plugin should do and how to publish an advisory.

## The bundle

`publish.yml` writes the bundle to the `directory` branch, which the website checks out as a submodule and builds its pages from. It runs on each change of the index on `main`, each day, after each run of `checks.yml`, and by hand, and commits only when something changed.

| Path | Contents |
|---|---|
| `index.json` | The listings, their authors, core's features and the advisories, with `generated_at`. `index.schema.json` beside it describes it |
| `media/<id>/` | Each listing's cover and screenshots, as its folder has them |
| `authors/<login>/avatar.*` | Each author's avatar: theirs, or GitHub's when they gave none |
| `readmes/<id>/<language>.md` | The README of the latest release in each language: from the crate's `.crate`, the module's zip on proxy.golang.org, the Composer package's repository at the release's commit, whose `php/README.md` goes before its `README.md`, or a kit's repository |
| `changelogs/<id>.md` | The repository's `CHANGELOG.md` at the commit of the latest release |
| `checks.json` | Every run of the directory's check, by listing and language, which `schema/checks.schema.json` describes |

A listing in `index.json` carries what its registries say of its package in each language: its releases and what each requires of Halogen, its license, and the runs of the directory's check on its latest release.

- **Numbers** are GitHub's stars, crates.io's downloads in the last 90 days, pkg.go.dev's importers and Packagist's installs in the last 30 days. Each carries the day it was read, `as_of`.
- **A source that fails** keeps its last value from the branch, and the run warns about it, so an outage never empties a page.
- **Official** means that every crate has the `halogenhq` organization's team among its owners on crates.io, every module is under `github.com/halogenhq/` or `halogenhq.dev/`, and every Composer package has the vendor `halogen`.
- **Labels** say Abandoned, Archived, Yanked, Advisory (on the latest release), or Possibly unmaintained (no release across two of Halogen's minors).
- **The day it was listed** is when its `listing.toml` reached `main`.

## The checks

`checks.yml` runs each night. It plans every combination that `checks.json` lacks, or that ran more than a week ago:

- each listing's latest release, in each language that it ships;
- each Halogen release that the release's requirement allows, from 0.4.0;
- the Laravel that the Halogen release requires, and the newest patch of that minor, or in PHP the newest release of each major that it allows;
- each engine, in one job that builds once: SQLite, PostgreSQL 19, MySQL 9.7 and MariaDB 12.3, whose services start as the plugin template's CI starts them.

It runs each with `compatibility.yml` and records each result, with the job's page and its time, in `checks.json`, which `publish.yml` then publishes. A package or a starter that isn't public, as a paid listing's may be, isn't checked, and the directory says so. A matrix holds 256 combinations, so the oldest go first and the rest wait a night.

| Type | What passes |
|---|---|
| Plugin | It boots in a panel, runs its migrations, passes the test kit's conformance check on each renderer and serves the panel's first page, on each engine |
| Theme | `assert_theme_conforms`, Go's `AssertThemeConforms` or PHP's `assertThemeConforms`, against the version of the theme contract that it targets, on each renderer |
| Icon set | `assert_icon_set_conforms`, Go's `AssertIconSetConforms` or PHP's `assertIconSetConforms`: it keeps a set's rules and gives every place where the release's panel shows an icon of its own one that it draws. A panel that adds it with `icon_set`, `IconSet` or `iconSet` draws each icon that its login page names, on each renderer |
| Kit | Its starter's application builds, migrates and serves its first page on each engine, on the Halogen and the Laravel that it locks |

## Check a plugin in its own CI

`halogen-link-checker` calls the directory's check from its own `.github/workflows/compatibility.yml`. `make:halogen-plugin` writes this file.

```yaml
name: compatibility

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  rust:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v2
    with:
      language: rust
      package: halogen-link-checker
      plugin: halogen_link_checker::LinkChecker
  go:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v2
    with:
      language: go
      package: github.com/acme/halogen-link-checker/go
      plugin: linkchecker.New
  php:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v2
    with:
      language: php
      package: acme/halogen-link-checker
      plugin: Acme\LinkChecker\LinkChecker::make
```

| Input | Value |
|---|---|
| `language` | `rust`, `go` or `php` |
| `package` | The crate, the module's path, the Composer package, or a kit's repository as `owner/name` |
| `plugin` | The plugin's type, which implements `Default`, or in Go and PHP its constructor, which takes no argument. `halogen_link_checker::LinkChecker[halogen_link_checker::CheckUser]`, `linkchecker.New[linkchecker.CheckUser]` and `Acme\LinkChecker\LinkChecker::make[Acme\LinkChecker\CheckUser]` check it over a user type of the package's own. A theme's type or constructor. None for a kit |
| `renderers` | The renderers that the plugin has components for, by ID and separated by commas. Every renderer without it |
| `version` | A published version to check instead of the repository |
| `mode` | `plugin`, the default, `panel`, `theme`, `icon-set` or `kit`. In `panel`, for PHP alone, `plugin` is a static method that takes the panel and returns it |
| `engines` | The engines of a plugin, a panel or a kit, separated by commas: `sqlite,postgres,mysql,mariadb` without it |
| `halogen`, `laravel` | One Halogen release, and one Laravel release, to check on instead of every one |
| `record` | The name that `checks.yml` uploads each result under. Nothing is uploaded without it |

- A crate is checked on every Halogen release from 0.4.0 that its requirement allows and that isn't yanked.
- A module is checked on the Halogen version that its `go.mod` requires, and on each later release that is compatible with it.
- A Composer package is checked on every stable Halogen release that its `require` allows, as Composer reads it.
- A crate or a module runs on the Laravel that the Halogen release requires, and on the newest patch of that minor. A Composer package runs on the least Laravel that the Halogen release allows, and on the newest of each major, in Laravel's own skeleton on PHP 8.4.
- The repository's Composer package is installed as Packagist would archive it, without the files that `.gitattributes` leaves out with `export-ignore`.
- A PHP application publishes the migrations of the packages that it installs, by the tags that end in `migrations`, as a host does.
- A PHP application opens the panel's home and each page of its navigation, and fails where one answers 500.
- The check fails when no Halogen release fits, since nothing was checked.
- The application has a user of its own, the plugin's tables, the test kit's database notifications, which a queued action needs, and nothing else of a host. A plugin that needs more [brings it](CONTRIBUTING.md#check-a-plugin-that-needs-the-hosts-types), and each of its settings needs a default.

A workflow at `@v1`, as Halogen 0.4's `make:halogen-plugin` writes it, names the language with `edition:`. To move it to `@v2`, change the ref and rename `edition:` to `language:`.

## Work on the checks

The checks and the publisher are TypeScript that Node runs as it is, with no build. Halogen's frontend uses the same toolchain. Composer answers what a PHP constraint allows, so the tests need `composer` too.

```shell
npm ci
npm test              # the unit tests, on recorded answers of the registries
npm run check         # the listings, the authors, the advisories and core's features, with no request
npm run types:check
npm run format
```

`PREVIOUS=previous OUTPUT=bundle node src/bin/publish.ts` writes the bundle into `bundle/`, from a checkout of the `directory` branch in `previous/` if there is one. `GITHUB_TOKEN` raises GitHub's limits.

`tools/cover` needs Playwright's Chromium, which `npx playwright install chromium` downloads. `node tools/cover/forge.ts` writes the covers of Halogen's own listings from their pages on the public demo, and `node tools/cover/render.ts` an author's from their crops.

| Workflow | Runs on | Does |
|---|---|---|
| `listing` | A pull request, with `main`'s code | Checks the files, the images, the names, the registries and the owners |
| `build` | A pull request | Runs `compatibility` on the latest release of each package that the pull request lists, or on its kit's starter |
| `compatibility` | A call | Checks one package on each Halogen release that it allows, or a kit's starter |
| `checks` | Each night, and by hand | Runs `compatibility` on each combination that is due, and records the results |
| `publish` | `main`, each day, after `checks`, and by hand | Writes the bundle to the `directory` branch |
| `ci` | A pull request and `main` | Tests the checks and the publisher, and audits the workflows |
| `unlisted` | Each Monday | Keeps an issue with the packages that depend on Halogen and have no listing |

`v1` is the tag that plugins call. It moves with each change that a caller doesn't notice.

## License

The code and the data are under the [MIT license](LICENSE). A listing's images and README belong to its author.
