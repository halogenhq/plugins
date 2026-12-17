# Halogen plugins

The index of the plugins and themes for [Halogen](https://halogenhq.dev), in its Rust and Go editions, and the site that shows it at [halogenhq.dev/plugins](https://halogenhq.dev/plugins).

| Path | Contents |
|---|---|
| `listings/` | `<id>.toml` and its image for each plugin |
| `advisories.toml` | Security advisories, which `halogen:doctor --advisories` reads from `main` |
| `built-in.toml` | What Halogen's core ships, which the site lists beside the plugins so that nobody rebuilds it |
| `schema/` | The JSON Schemas of the three |
| `src/`, `test/` | The checks, and what the site shows of each listing |
| `fixtures/` | The application that each plugin is checked in |
| `site/`, `wrangler.jsonc` | The site, and the Worker that serves it |

[CONTRIBUTING.md](CONTRIBUTING.md) says how to list a plugin, what a plugin should do and how to publish an advisory.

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

## The site

The site is static. Astro builds its pages, Tailwind styles them, and Pagefind indexes them for the search and its filters: edition, renderer, kind, category and pricing. It reads the index with the checks' own reader, so it shows only what they accept.

| Page | Shows |
|---|---|
| `/plugins/` | Every listing by health, then what core ships, with the search and the filters |
| `/plugins/<id>/` | A listing's badges and labels, its health, the Halogen releases that it was checked on or declares, its install lines, its disclosures and its advisories |
| `/plugins/built-in/<id>/` | A feature of core, with its page in each edition's docs |
| `/plugins/compatibility/` | Each listing's latest release against Halogen's releases |
| `/plugins/advisories/` | The advisories |

Beside the index, it reads:

- `facts.json` from the `facts` branch: what the registries say about each listing, which `facts.yml` writes each day.
- `checks.json` from the same branch, once the nightly check writes it: for each listing and edition, the version that it checked and its result on each Halogen release and renderer, as `{ "link-checker": { "rust": { "version": "0.2.0", "halogen": { "0.4.1": { "react": "passed" } } } } }`.
- Halogen's own releases, from crates.io's index and the Go module proxy, as it builds.

A fact that none of them holds shows as not checked yet, never as met. `site.yml` builds the site on each change of these on `main` and each morning, and deploys it as a Worker of static assets on the route `halogenhq.dev/plugins*`, with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from the repository's secrets.

## Work on the checks and the site

The checks are TypeScript that Node runs as it is, with no build. Halogen's frontend uses the same toolchain.

```shell
npm ci
npm test              # the unit tests, on recorded answers of the registries
npm run check         # the listings, the advisories and core's features, with no request
npm run types:check
npm run format
npm run site:dev      # the site, on the facts.json and checks.json at the root if they are there
npm run site:build    # into site/dist, with its search index
```

| Workflow | Runs on | Does |
|---|---|---|
| `listing` | A pull request, with `main`'s code | Checks the files, the names, the registries and the owner |
| `build` | A pull request | Runs `compatibility` on the latest release of each package that the pull request lists |
| `compatibility` | A call | Checks one package on each Halogen release that it allows |
| `ci` | A pull request and `main` | Tests the checks, builds the site and audits the workflows |
| `facts` | Each day | Commits `facts.json`, the registries' answers for each listing, to the `facts` branch |
| `site` | `main`, and each day after `facts` | Builds the site and deploys it |
| `unlisted` | Each Monday | Keeps an issue with the packages that depend on Halogen and have no listing |

`v1` is the tag that plugins call. It moves with each change that a caller doesn't notice.

## License

The code and the data are under the [MIT license](LICENSE). An image belongs to its plugin's author.
