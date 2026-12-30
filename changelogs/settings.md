# Changelog

All notable changes to `halogen-settings` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/settings`, on Spatie's laravel-settings. A page edits a settings class, and `PerTenant` gives each tenant its own values.

### Changed

- The plugin requires Halogen 0.7.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.

### Fixed

- Rust: a `Secret` is stored encrypted in every shape that a group holds, such as an enum, a tuple, a map with numbers as keys or a type that holds itself.
- Rust: a group that 0.1.0 stored still loads, and its next save stores it in the 0.2.0 form.
- Rust: after you upgrade, save each settings group that has a `Secret` once, for the application and for each tenant.

## [0.1.0] - 2026-12-21

### Added

- Typed groups of settings, each a struct of the application's kept as one row of one table, which the application's code loads and saves for the application or for a tenant.
- A store for a schema page reads the group's row and checks each save against its revision, read with the row locked, so a save that another overtook merges in the form.
- A cache of each group serves the application's reads, which a save fills once it commits and a read never overwrites.
- A field that the stored group lacks takes its default, in a nested struct too, so an added field needs no migration.
- A `Secret` is stored encrypted with the application's key, in the table and in the cache, at any depth of the group.

[0.3.0]: https://github.com/halogenhq/halogen-settings/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-settings/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/halogenhq/halogen-settings/releases/tag/v0.1.0
