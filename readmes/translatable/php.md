# Halogen Translatable for Laravel PHP

Edit your translated models in a [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-translatable](https://spatie.be/docs/laravel-translatable).

Halogen has [translatable fields](https://halogenhq.dev/php/docs/0.x/forms/translatable-fields) of its own. Use this plugin when your models already use Spatie's package. The panel then reads and writes each translation through your model, with its mutators, accessors and fallback.

## Install

You need Halogen at the same version.

```shell
composer require halogen/translatable
```

Make the model translatable as [Spatie's guide](https://spatie.be/docs/laravel-translatable/v6/installation-setup) shows: a `json` column for each translated attribute, the `HasTranslations` trait and the attributes' names.

Then name the languages of your content and the driver, in the panel's provider:

```php
use Halogen\Translatable\TranslatableDriver;

return Panel::make('admin')
    ->contentLocale('en', 'English')
    ->contentLocale('vi', 'Tiếng Việt')
    ->translationDriver(TranslatableDriver::class);
```

The code of a language, such as `pt-BR`, is also its key in the column. If your columns hold `pt_BR`, rename those keys first.

## Use it

Call `translatable()` on the fields, columns and entries of those attributes. The form gets a **Content language** switcher, and [Halogen's guide](https://halogenhq.dev/php/docs/0.x/forms/translatable-fields) shows the rest, such as required languages and a filter for missing translations.

## What a save does

- Each language that changed is set with `setTranslation()`, so your mutator runs and your listeners get `TranslationHasBeenSetEvent`.
- An empty value removes the translation. Spatie then sets the remaining ones again, so their events come again too.
- A language that didn't change isn't set again.
- A language that the panel doesn't list keeps its value.

Your model's `creating` and `updating` events see the translations.

## What shows when a translation is missing

A list and the record page show the value in the fallback language, with a mark that names it. The fallback language is the first of these that is set:

1. the model's `getFallbackLocale()`
2. the locale that you give to `Translatable::fallback()`
3. `app.fallback_locale`

If the record has no value in that language either, `fallbackAny` shows the first language that has one.

A model whose `$useFallbackLocale` is `false` shows nothing instead.

- A search looks in the shown language and in the fallback language of the package or the application. It doesn't use a model's own fallback.
- An export and the API give each language as it is, without a fallback.
- The edit form shows the stored text, without your accessor.

## Limits

- The plugin translates text. Don't call `translatable()` for an attribute whose translations are arrays.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/translatable |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
