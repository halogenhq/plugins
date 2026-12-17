# Halogen plugins

The index of the plugins, themes, icon sets and kits for [Halogen](https://halogenhq.dev), in its Rust and Go editions, and the checks that every listing passes. The directory opens to outside authors with Halogen 0.5.0.

| Path | Contents |
|---|---|
| `listings/<id>/` | Each listing's `listing.toml`, its cover and its screenshots |
| `authors/<login>/` | Each author's `author.toml`, and their avatar if they have one |
| `advisories.toml` | Security advisories, which `halogen:doctor --advisories` reads from `main` |
| `built-in.toml` | What Halogen's core ships, which the directory lists beside the plugins so that nobody rebuilds it |
| `schema/` | The JSON Schemas of these files |
| `src/`, `test/` | The checks, and what the site shows of each listing |
| `fixtures/` | The application that each plugin is checked in |
| `tools/cover/` | The template of the covers, and the script that draws Halogen's own from The Forge |
| `site/`, `wrangler.jsonc` | The first site of the directory, which the website's pages replace |

[CONTRIBUTING.md](CONTRIBUTING.md) says how to list a plugin, what the images are, what a plugin should do and how to publish an advisory.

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
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v1
    with:
      edition: rust
      package: halogen-link-checker
      plugin: halogen_link_checker::LinkChecker
  go:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v1
    with:
      edition: go
      package: github.com/acme/halogen-link-checker/go
      plugin: linkchecker.New
```

| Input | Value |
|---|---|
| `edition` | `rust` or `go` |
| `package` | The crate, or the module's path |
| `plugin` | The plugin's type, which implements `Default`, or its constructor, which takes no argument. `halogen_link_checker::LinkChecker[halogen_link_checker::CheckUser]` and `linkchecker.New[linkchecker.CheckUser]` check it over a user type of the package's own |
| `renderers` | The renderers that the plugin has components for, by ID and separated by commas. Every renderer without it |
| `version` | A published version to check instead of the repository |

- A crate is checked on every Halogen release from 0.4.0 that its requirement allows and that isn't yanked.
- A module is checked on the Halogen version that its `go.mod` requires, and on each later release that is compatible with it.
- On each one, an application of its own boots the plugin in a panel, runs the test kit's conformance check on each renderer and asks for the panel's first page.
- The check fails when no Halogen release fits, since nothing was checked.
- The application has a user of its own, the plugin's tables and nothing else of a host. A plugin that needs more [brings it](CONTRIBUTING.md#check-a-plugin-that-needs-the-hosts-types), and each of its settings needs a default.

## Work on the checks

The checks are TypeScript that Node runs as it is, with no build. Halogen's frontend uses the same toolchain.

```shell
npm ci
npm test              # the unit tests, on recorded answers of the registries
npm run check         # the listings, the authors, the advisories and core's features, with no request
npm run types:check
npm run format
```

`tools/cover` needs Playwright's Chromium, which `npx playwright install chromium` downloads. `node tools/cover/forge.ts` writes the covers of Halogen's own listings from their pages on the public demo, and `node tools/cover/render.ts` an author's from their crops.

| Workflow | Runs on | Does |
|---|---|---|
| `listing` | A pull request, with `main`'s code | Checks the files, the images, the names, the registries and the owners |
| `build` | A pull request | Runs `compatibility` on the latest release of each package that the pull request lists |
| `compatibility` | A call | Checks one package on each Halogen release that it allows |
| `ci` | A pull request and `main` | Tests the checks, builds the first site and audits the workflows |
| `facts` | Each day | Commits `facts.json`, the registries' answers for each listing, to the `facts` branch |
| `site` | `main`, and each day after `facts` | Builds the first site, and deploys it when the repository has Cloudflare's secrets |
| `unlisted` | Each Monday | Keeps an issue with the packages that depend on Halogen and have no listing |

`v1` is the tag that plugins call. It moves with each change that a caller doesn't notice.

## License

The code and the data are under the [MIT license](LICENSE). A listing's images belong to its author.
