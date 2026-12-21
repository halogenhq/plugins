# Changelog

All notable changes to `halogen-health` are documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [Unreleased]

## [0.1.0] - 2026-12-21

### Added

- A Health page, over Spatie's laravel-health, has a card for each of the application's checks with what it measured or its status in words, and a table of the runs before the last one.
- **Run checks** runs every check and keeps the run once the action's transaction commits, five times a minute at most for each user, and its toast says when the run fails.
- The sidebar and a card on the home dashboard count the checks that need attention.
- The panel brings laravel-health's commands and its table of runs, beside any other Spatie package, and the Go module makes the port's database store its first store.
- The catalog words laravel-health's built-in checks and what they find in the request's locale, in English and Vietnamese, and `catalog_translations::<HealthText>` (`CatalogTranslations(health.Catalog, ...)`) rewords it or adds a locale.
- The panel lists the plugin's checks among its abilities as `HealthPolicy::view` and `RunHealthChecks::authorize`, which a roles plugin grants.
- `CheckUser` is the user whom the plugin directory's check signs in.

[Unreleased]: https://github.com/halogenhq/halogen-health/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/halogenhq/halogen-health/releases/tag/v0.1.0
