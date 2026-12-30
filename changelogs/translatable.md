# Changelog

All notable changes to `halogen-translatable` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/translatable`, on Spatie's laravel-translatable. It works for every model with `HasTranslations`.

### Changed

- The plugin requires Halogen 0.7.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.

## [0.1.0] - 2026-12-21

### Added

- The panel's translation driver over Spatie's laravel-translatable sets each locale that a save changes through the model's mutator and Spatie's `TranslationHasBeenSetEvent`, removes a blank one, and keeps a locale that the panel doesn't list.
- A list, a View page and an export read each value through the model's accessor and fallback, and say which locale gave it.
- The plugin brings Spatie's settings, which the environment fills, such as `TRANSLATABLE_FALLBACK_LOCALE`, so the application lists no provider of the package.
- `Translatable::model` names each model whose `HasTranslations` columns the panel translates, and a Go model is translated by the `translatable.Model` methods that it implements.

[0.3.0]: https://github.com/halogenhq/halogen-translatable/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-translatable/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/halogenhq/halogen-translatable/releases/tag/v0.1.0
