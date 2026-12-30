# Changelog

All notable changes to `halogen-backup` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/backup`, on Spatie's laravel-backup.

### Changed

- The plugin requires Halogen 0.7.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.
- The plugin's texts are translated with Laravel's language files. Your application's own `lang` files reword a text or add a language.
- Go: the plugin requires laravel-backup-go 0.1.5 or later. A download and a delete reach a disk that `ResolveDisk` makes.

### Removed

- `BackupText` in Rust and `backup.Catalog` in Go are gone. Move what you gave `catalog_translations` or `CatalogTranslations` to `lang/<locale>.json`, with the English text as the key.

## [0.1.0] - 2026-12-21

### Added

- A Backups page, over Spatie's laravel-backup, has a card for each monitored destination that says what is wrong with it, how old its newest archive is and how much room its archives take, and one list of the archives of all of them.
- **Back up now** makes a whole backup on the `backups` queue, one at a time and five an hour for each user, which the panel follows and whose database notification says how it went.
- A run that fails as a whole, scheduled or not, shows on a card until a run succeeds, and laravel-backup's errors go to the application's log while the page words them in the plugin's catalog.
- A download streams an archive from its disk, behind an ability of its own and the user's password.
- A delete removes an archive, but for the newest of its destination.
- The sidebar counts the unhealthy destinations.
- The catalog speaks English and Vietnamese, and `catalog_translations::<BackupText>` (`CatalogTranslations(backup.Catalog, ...)`) rewords it or adds a locale.
- The panel lists the plugin's checks among its abilities by the same names in both languages: `BackupPolicy::view_any`, `view`, `create`, `update` and `delete`, `DownloadArchive::authorize` and `BackUpNow::authorize`.

[0.3.0]: https://github.com/halogenhq/halogen-backup/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-backup/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/halogenhq/halogen-backup/releases/tag/v0.1.0
