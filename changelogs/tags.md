# Changelog

All notable changes to `halogen-tags` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/tags`, on Spatie's laravel-tags.

### Changed

- The plugin requires Halogen 0.7.
- A page of tags takes its name in the sidebar from `navigation_label` in Rust and `NavigationLabel` in Go. If you set `plural_model_label("Topics")` for the sidebar, set `navigation_label("Topics")` too, and write the plural label in lowercase, as in "10 topics".

### Fixed

- iOS doesn't zoom in when you tap the field, on an iPad too.
- A suggestion's name is centered in its row on a touch screen.
- On a phone, the input stays on the line of the last tag when there is room for it.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.
- The plugin's texts are translated with Laravel's language files. Your application's own `lang` files reword a text or add a language.

### Removed

- `TagsText` in Rust and `tags.Catalog` in Go are gone. Move what you gave `catalog_translations` or `CatalogTranslations` to `lang/<locale>.json`, with the English text as the key.

## [0.1.0] - 2026-12-21

### Added

- A field, over Spatie's laravel-tags, writes the tags of one type of a record, with a column and an entry of their names, and refuses a tag of another type as the user types.
- The field creates a tag only for a user whom `creates_tags_for` (`CreatesTagsFor`) allows, and searches its type's tags in the reader's locale.
- A filter keeps the records with any, or every, of the chosen tags of a type, and offers the type's tags as the user types.
- A page of each type's tags counts the records that carry each, finds one by its name, renames one in each language, keeps their order and deletes one, for the users whom `TagsUser` (`tags.User`) lets in, and files in the application's sidebar group or cluster.
- `TagsPlugin::default().tag_model::<Label>()` lists the application's own tag model on the pages, through `TagsModel` beside laravel-tags' `TagModel`.
- Under a tenant, each type is the tenant's own, unless `shared_type` or `shared_untyped` (`SharedType`, `SharedUntyped`) shares it.
- A deleted owner's tags come off it, for each model that the plugin names.
- A replicated record carries its source's tags, and an import column takes a cell of names.
- The catalog speaks English and Vietnamese, and `catalog_translations::<TagsText>` (`CatalogTranslations(tags.Catalog, ...)`) rewords it or adds a locale.

[0.3.0]: https://github.com/halogenhq/halogen-tags/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-tags/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/halogenhq/halogen-tags/releases/tag/v0.1.0
