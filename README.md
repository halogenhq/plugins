# Halogen plugins

The index of the plugins and themes for [Halogen](https://halogenhq.dev), in its Rust and Go editions.

| Path | Contents |
|---|---|
| `listings/` | `<id>.toml` and its image for each plugin |
| `advisories.toml` | Security advisories, which `halogen:doctor --advisories` reads from `main` |
| `schema/` | The JSON Schemas of both |
| `src/`, `test/` | The checks |
| `fixtures/` | The application that each plugin is checked in |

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
| `plugin` | The plugin's type, which implements `Default`, or its constructor, which takes no argument. `linkchecker.New[linkchecker.CheckUser]` checks it over a user type of the module's own |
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
npm run check         # the listings and the advisories, with no request
npm run types:check
npm run format
```

| Workflow | Runs on | Does |
|---|---|---|
| `listing` | A pull request, with `main`'s code | Checks the files, the names, the registries and the owner |
| `build` | A pull request | Runs `compatibility` on the latest release of each package that the pull request lists |
| `compatibility` | A call | Checks one package on each Halogen release that it allows |
| `ci` | A pull request and `main` | Tests the checks and audits the workflows |
| `facts` | Each day | Commits `facts.json`, the registries' answers for each listing, to the `facts` branch |
| `unlisted` | Each Monday | Keeps an issue with the packages that depend on Halogen and have no listing |

`v1` is the tag that plugins call. It moves with each change that a caller doesn't notice.

## License

The code and the data are under the [MIT license](LICENSE). An image belongs to its plugin's author.
