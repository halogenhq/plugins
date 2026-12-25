# Halogen plugins

The plugins, themes, icon sets and starter kits that you see on [halogenhq.dev/plugins](https://halogenhq.dev/plugins). [Halogen](https://halogenhq.dev) is open-source admin panels for Laravel.

## List your plugin

Free and paid plugins are welcome.

1. Release your plugin. [Publishing a plugin](https://halogenhq.dev/rust/docs/0.x/plugins/publish-a-plugin) shows how, from the first command.
2. Fork this repository and add `listings/<id>/`, with a `listing.toml`, a cover and at least one screenshot.
3. The first time, add yourself in `authors/<your GitHub login>/`.
4. Open a pull request. The checks tell you what is missing.

[CONTRIBUTING.md](CONTRIBUTING.md#list-a-plugin) has every key and image size, and [Halogen Tags](listings/tags) is a complete example.

You don't come back here for a release. The directory reads your versions, downloads and README each day.

## Check a plugin in its own CI

The same check that a listing has to pass runs in your repository too. [The directory's check](docs/checks.md) shows the workflow and what it asks.

## Report a problem

- A vulnerability in a plugin: tell the people who maintain it, then [publish an advisory](CONTRIBUTING.md#publish-an-advisory).
- A vulnerability in this repository: [report it privately](https://github.com/halogenhq/plugins/security/advisories/new).
- A listing that breaks the rules: use the [takedown form](https://github.com/halogenhq/plugins/issues/new?template=takedown.yml).

Ask anything else in [Discussions](https://github.com/halogenhq/halogen/discussions).

## Work on the directory

[How the directory is built](docs/directory.md) covers the files, the checks and the workflows.

## License

[MIT](LICENSE). A listing's images and README belong to its author.
