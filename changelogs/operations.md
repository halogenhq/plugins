# Changelog

All notable changes to `halogen-operations` are documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [Unreleased]

## [0.1.0] - 2026-12-21

### Added

- A Queues page has a card for the default connection's queue and each queue that the plugin names, with how many jobs wait, are delayed and run, and how long the oldest has waited.
- Lists of the failed jobs, the batches and the workflows' runs, each with a page of its own, show no payload, input or output, and an error only on its job's or run's page.
- Users who manage the queued work forget a failed job or a selection of them, cancel a batch or a run and retry a run, and Go retries a failed job, a selection of them and a batch's.
- A Schedule page shows each scheduled task's health, last run and next one, for an application with Spatie's schedule monitor.
- The sidebar counts the failed jobs and the scheduled tasks that failed, are late or aren't synced.
- The catalog speaks English and Vietnamese in the request's locale, and `catalog_translations::<OperationsText>` (`CatalogTranslations(operations.Catalog, ...)`) rewords it or adds a locale.
- The panel lists the plugin's checks among its abilities by the same names in both languages: `OperationsPolicy` for the three resources and the two pages, and each action's own `authorize`.

[Unreleased]: https://github.com/halogenhq/halogen-operations/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/halogenhq/halogen-operations/releases/tag/v0.1.0
