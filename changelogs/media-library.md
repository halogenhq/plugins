# Changelog

All notable changes to `halogen-media-library` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/media-library`, on Spatie's laravel-medialibrary.

### Changed

- The plugin requires Halogen 0.7.
- The field, the thumbnails and the crop editor follow the sizes and colors of the 0.7 panel.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.
- The plugin's texts are translated with Laravel's language files. Your application's own `lang` files reword a text or add a language.

### Removed

- `MediaLibraryText` in Rust and `medialibrary.Catalog` in Go are gone. Move what you gave `catalog_translations` or `CatalogTranslations` to `lang/<locale>.json`, with the English text as the key.

## [0.1.0] - 2026-12-21

### Added

- The `MediaUpload` field, over Spatie's media library, uploads a collection of a record's files through the panel's upload route and hands each to the library as a stream.
- `MediaUpload` reorders, renames, crops and deletes the media, and a crop is the media's manipulation, so the original stays whole.
- `MediaUpload` refuses another record's media, leaves no file behind when its save rolls back, copies its media to a replicated record and names itself by its label in its limit's message.
- The `MediaThumbnails` column, which reads a page's media with one query, and entry.
- The Media page lists every collection's media, filtered by owner type, collection and type, with a download of the original, a rename, a delete and the conversions generated again on the queue, three times an hour for a user.
- A panel with tenants shows the Media page only after `across_tenants()` (`AcrossTenants`).
- A private collection's files reach the browser by a link that lasts thirty minutes, the disk's own where it signs one, else a signed route of the plugin's.
- The catalog speaks English and Vietnamese, and `catalog_translations::<MediaLibraryText>` (`CatalogTranslations(medialibrary.Catalog, ...)`) rewords it or adds a locale.
- The panel lists the plugin's checks among its abilities by the same names in both languages: `MediaPolicy::view_any`, `view`, `create`, `update` and `delete`, `DownloadMedia::authorize`, `RenameMedia::authorize` and `RegenerateConversions::authorize`.

[0.3.0]: https://github.com/halogenhq/halogen-media-library/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-media-library/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/halogenhq/halogen-media-library/releases/tag/v0.1.0
