# halogen-translatable

A [Halogen](https://github.com/halogenhq/halogen) panel's translatable fields, columns and entries over Spatie's [laravel-translatable](https://spatie.be/docs/laravel-translatable-rust). Each locale's value goes through the model's own mutator, accessor and fallback, and Spatie's `TranslationHasBeenSetEvent` reaches your listeners.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-translatable
```

Make the model translatable as Spatie's [installation](https://spatie.be/docs/laravel-translatable-rust/v1/installation-setup) says: a `Json<Value>` column for each translatable attribute, and an `impl HasTranslations` that names them in `TRANSLATABLE`.

Then name the panel's content locales and the models that the plugin translates, in `src/admin/mod.rs`:

```rust
use halogen_translatable::Translatable;

Panel::new(AdminPolicy::view_panel)
    .content_locale("en", "English")
    .content_locale("vi", "Tiếng Việt")
    .plugin_with(Translatable::new().model::<Meetup>())
```

Mark the fields, columns and entries over those columns with `translatable()`, as Halogen's [guide](https://halogenhq.dev/rust/docs/0.x/forms/translatable-fields) shows. The panel brings laravel-translatable's service provider, with its settings, so your application lists no provider of it. A panel that gives its own `translation_driver` beside the plugin fails to boot, and so does a translatable field over a column that its model's `TRANSLATABLE` leaves out.

## What a save does

Halogen hands the plugin each locale that a save changes, and the plugin sets it with Spatie's `set_translation`, or removes a blank one with `forget_translation`, on a copy of the record:

- The model's `mutate_translation` runs on the value, and Spatie dispatches `TranslationHasBeenSetEvent`.
- A locale whose value is unchanged isn't set again, so the mutator never runs twice on a value that it gave.
- A locale that the panel doesn't list keeps its value, such as `fr` that another part of your application wrote.
- Spatie removes a locale by setting the ones that stay again, so their events come again too.

An edit sets the locales after the resource's `before_save`, on a copy of the stored record. A create inserts `{}` in each translatable column, then sets the locales on the created record and writes them with an update, in the create's transaction, since laravel-rust has no unsaved model for Spatie to change. So a `Created` listener and the model's `creating` hook see the empty maps, and the `Updated` that follows carries the translations. A replaced create, such as the resource's `create_record`, receives the empty maps too.

## What a list shows

A list, the View page and an export read each value with Spatie's `get_translation`, through the model's `access_translation`. A list and the View page fall back as Spatie does: to the model's `get_fallback_locale`, else `TRANSLATABLE_FALLBACK_LOCALE`, else `APP_FALLBACK_LOCALE`, then with `TRANSLATABLE_FALLBACK_ANY` to the first locale that the record holds. They mark a value that came from another locale with it. A model whose `use_fallback_locale` is `false` shows no fallback. An export writes each locale's value without one. The edit form shows what the column stores, since the accessor's output saved back would go through the mutator.

A search looks in the shown locale and in the package's fallback, else the application's, since it reads no record and so no model's own fallback.

## Configuration

laravel-translatable reads its settings from the environment: `TRANSLATABLE_FALLBACK_LOCALE`, `TRANSLATABLE_FALLBACK_ANY`, `TRANSLATABLE_ALLOW_NULL`, `TRANSLATABLE_ALLOW_EMPTY_STRING` and `APP_FALLBACK_LOCALE`, which its [documentation](https://spatie.be/docs/laravel-translatable-rust) describes.

## Compatibility

| halogen | halogen-translatable |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on each Halogen release that the crate allows.

## Development

The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/translatable cargo test
DATABASE_URL=mysql://root@127.0.0.1/translatable cargo test
DATABASE_URL=mariadb://root@127.0.0.1/translatable cargo test
```

halogen enables laravel-rust's `database` feature, which compiles only beside a driver, and leaves the driver to the application. The tests take SQLite's, PostgreSQL's and MySQL's, which serves MariaDB too, from the dev-dependencies, and a check of the crate alone takes SQLite's through the `database-sqlite` feature, as its workflows and docs.rs do.

## License

Licensed under the [MIT license](LICENSE).
