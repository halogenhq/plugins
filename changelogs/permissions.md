# Changelog

All notable changes to `halogen-permissions` up to 0.3 are documented in this file. Its later releases have Halogen's version, and [Halogen's changelog](https://github.com/halogenhq/halogen/blob/main/CHANGELOG.md) has their changes. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and every package of the plugin follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at one version.

## [0.3.0] - 2026-12-26

### Added

- Halogen for Laravel PHP: `composer require halogen/permissions`, on Spatie's laravel-permission. In a panel with tenants, `TenantTeamResolver` uses Spatie's teams.

### Changed

- The plugin requires Halogen 0.7.

## [0.2.0] - 2026-12-23

### Changed

- The plugin requires Halogen 0.6 and Laravel 0.5.
- The plugin's texts are translated with Laravel's language files. Your application's own `lang` files reword a text or add a language.
- An editor deletes a role only when they hold each of its abilities, on its row and in a bulk action.
- A super admin may always delete a role, except the super-admin role.

### Removed

- `PermissionsText` in Rust and `permissions.Catalog` in Go are gone. Move what you gave `catalog_translations` or `CatalogTranslations` to `lang/<locale>.json`, with the English text as the key.

## [0.1.1] - 2026-12-21

### Fixed

- `CheckUser` implements `Default` in Rust, as the plugin directory's check signs in its default value.

## [0.1.0] - 2026-12-21

### Added

- A hook before each of the panel's checks, over Spatie's laravel-permission, denies an ability that the user's roles don't hold and leaves the rest to the policy, from grants read once for each request.
- A roles page under a guard named for the panel grants the panel's abilities in groups under their labels, sets apart the names that the panel doesn't check, and lets an editor grant only what they hold.
- **Roles**, a record action and a bulk action on the users resource, gives and takes roles, with a **Roles** column, a filter by role and an entry in the activity log for each change.
- The super-admin role holds every ability, only a super admin gives it or edits it, nobody renames or deletes it, and its last holder keeps it.
- `RolePolicy` guards the roles page with abilities that roles grant like any other.
- In a panel with tenants, each tenant has its own roles through Spatie's teams, beside the application's roles, which only a super admin changes.
- The panel refuses to boot with Spatie's wildcards, or with Spatie's teams that the panel's tenants don't match.
- `migrate` creates Spatie's tables with the application's, with an index of the roles' names.
- The catalog speaks English and Vietnamese in the request's locale, and `catalog_translations::<PermissionsText>` (`CatalogTranslations(permissions.Catalog, ...)`) rewords it or adds a locale.
- `CheckUser` is the user whom the plugin directory's check signs in.

[0.3.0]: https://github.com/halogenhq/halogen-permissions/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/halogenhq/halogen-permissions/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/halogenhq/halogen-permissions/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/halogenhq/halogen-permissions/releases/tag/v0.1.0
