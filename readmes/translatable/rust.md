# Halogen Translatable for Laravel Rust

Edit your translated models in a [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-translatable](https://spatie.be/docs/laravel-translatable-rust).

Halogen has [translatable fields](https://halogenhq.dev/rust/docs/0.x/forms/translatable-fields) of its own. Use this plugin when your models already use Spatie's package. The panel then reads and writes each translation through your model, with its mutators, accessors and fallback.

## Install

You need Halogen at the same version.

```shell
cargo add halogen-translatable
```

Make the model translatable as [Spatie's guide](https://spatie.be/docs/laravel-translatable-rust/v1/installation-setup) shows: a `Json<Value>` column for each translated attribute, and an `impl HasTranslations` that names them in `TRANSLATABLE`.

Then name the languages of your content and the models to translate, in `src/admin/mod.rs`:

```rust
use halogen_translatable::Translatable;

Panel::new(AdminPolicy::view_panel)
    .content_locale("en", "English")
    .content_locale("vi", "Tiếng Việt")
    .plugin_with(Translatable::new().model::<Meetup>())
```

The plugin registers Spatie's service provider, so don't add it yourself.

## Use it

Call `translatable()` on the fields, columns and entries of those attributes. The form gets a **Content language** switcher, and [Halogen's guide](https://halogenhq.dev/rust/docs/0.x/forms/translatable-fields) shows the rest, such as required languages and a filter for missing translations.

The panel doesn't start if a translatable field's column isn't in `TRANSLATABLE`, or if the panel has a `translation_driver` of its own too.

## What a save does

- Each language that changed goes through the model's `mutate_translation`, and your listeners get `TranslationHasBeenSetEvent`.
- An empty value removes the translation. Spatie then sets the remaining ones again, so their events come again too.
- A language that didn't change isn't set again.
- A language that the panel doesn't list keeps its value.

A new record is first inserted with empty translations, then updated with yours, in one transaction. So the model's `creating` hook, a `Created` listener and the resource's `create_record` see no translations. Listen to `Updated` instead.

## What shows when a translation is missing

A list and the record page show the value in the fallback language, with a mark that names it. The fallback language is the first of these that is set:

1. the model's `get_fallback_locale`
2. `TRANSLATABLE_FALLBACK_LOCALE`
3. `APP_FALLBACK_LOCALE`

If the record has no value in that language either, `TRANSLATABLE_FALLBACK_ANY` shows the first language that has one.

A model whose `use_fallback_locale` is `false` shows nothing instead.

- A search looks in the shown language and in the fallback language from the environment. It doesn't use a model's own fallback.
- An export writes each language as it is, without a fallback.
- The edit form shows the stored text, without the model's `access_translation`.

## Options

laravel-translatable reads its settings from the environment: `TRANSLATABLE_FALLBACK_LOCALE`, `TRANSLATABLE_FALLBACK_ANY`, `TRANSLATABLE_ALLOW_NULL`, `TRANSLATABLE_ALLOW_EMPTY_STRING` and `APP_FALLBACK_LOCALE`. [Its documentation](https://spatie.be/docs/laravel-translatable-rust) explains each one.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-translatable |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](LICENSE)
