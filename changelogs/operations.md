# Changelog

All notable changes to `halogen-operations` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/operations`, with the Queues, Failed jobs, Batches and Schedule pages.

### Changed

- The plugin requires Halogen 0.7.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.
- The plugin's texts are translated with Laravel's language files. Your application's own `lang` files reword a text or add a language.
- The date of a failed job is labelled **Failed at**.
- The date that a batch finished is labelled **Finished at**.
- Rust: the plugin requires spatie-laravel-schedule-monitor 0.1.8. A task that isn't synced leaves the health of the others on the Schedule page.
- Go: the plugin requires laravel-schedule-monitor-go 0.1.3, whose migration installs on MySQL and MariaDB.

### Removed

- `OperationsText` in Rust and `operations.Catalog` in Go are gone. Move what you gave `catalog_translations` or `CatalogTranslations` to `lang/<locale>.json`, with the English text as the key.

## [0.1.0] - 2026-12-21

### Added

- A Queues page has a card for the default connection's queue and each queue that the plugin names, with how many jobs wait, are delayed and run, and how long the oldest has waited.
- Lists of the failed jobs, the batches and the workflows' runs, each with a page of its own, show no payload, input or output, and an error only on its job's or run's page.
- Users who manage the queued work forget a failed job or a selection of them, cancel a batch or a run and retry a run, and Go retries a failed job, a selection of them and a batch's.
- A Schedule page shows each scheduled task's health, last run and next one, for an application with Spatie's schedule monitor.
- The sidebar counts the failed jobs and the scheduled tasks that failed, are late or aren't synced.
- The catalog speaks English and Vietnamese in the request's locale, and `catalog_translations::<OperationsText>` (`CatalogTranslations(operations.Catalog, ...)`) rewords it or adds a locale.
- The panel lists the plugin's checks among its abilities by the same names in both languages: `OperationsPolicy` for the three resources and the two pages, and each action's own `authorize`.

[0.3.0]: https://github.com/halogenhq/halogen-operations/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-operations/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/halogenhq/halogen-operations/releases/tag/v0.1.0
