# Halogen Translatable for Laravel Go

Edit your translated models in a [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-translatable](https://github.com/spatie/laravel-translatable-go).

Halogen has [translatable fields](https://halogenhq.dev/go/docs/0.x/forms/translatable-fields) of its own. Use this plugin when your models already use Spatie's package. The panel then reads and writes each translation through your model, with its mutators, accessors and fallback.

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-translatable/go
```

Make the model translatable as [Spatie's guide](https://github.com/spatie/laravel-translatable-go) shows: a `db.JSON[any]` field for each translated attribute, and the methods `TranslatableAttributes`, `TranslationAttribute` and `SetTranslationAttribute` on its pointer.

In `SetTranslationAttribute`, assign a changed copy of the map to the field. Don't change the map in place, since the panel works on a copy of the record.

Then name the languages of your content and add the plugin, in `admin/panel.go`:

```go
import translatable "github.com/halogenhq/halogen-translatable/go"

halogen.NewPanel("admin", viewPanel).
	ContentLocale("en", "English").
	ContentLocale("vi", "Tiếng Việt").
	Plugins(translatable.New[models.User]())
```

The plugin installs Spatie's package, so don't list it yourself.

## Use it

Call `Translatable` on the fields, columns and entries of those attributes. The form gets a **Content language** switcher, and [Halogen's guide](https://halogenhq.dev/go/docs/0.x/forms/translatable-fields) shows the rest, such as required languages and a filter for missing translations.

The panel doesn't start if a translatable field's column isn't in `TranslatableAttributes`, or if the panel has a `TranslationDriver` of its own too.

## What a save does

- Each language that changed goes through the model's `MutateTranslation`, and your listeners get `TranslationHasBeenSetEvent`.
- An empty value removes the translation. Spatie then sets the remaining ones again, so their events come again too.
- A language that didn't change isn't set again.
- A language that the panel doesn't list keeps its value.

The translations are set after the resource's `BeforeCreate` or `BeforeSave`, so those hooks don't see them. The model's create events do.

## What shows when a translation is missing

A list and the record page show the value in the fallback language, with a mark that names it. The fallback language is the first of these that is set:

1. the model's `TranslationFallbackLocale`
2. `TRANSLATABLE_FALLBACK_LOCALE`
3. `APP_FALLBACK_LOCALE`

If the record has no value in that language either, `TRANSLATABLE_FALLBACK_ANY` shows the first language that has one.

A model whose `UseTranslationFallback` is `false` shows nothing instead.

- A search looks in the shown language and in the fallback language from the environment. It doesn't use a model's own fallback.
- An export writes each language as it is, without a fallback.
- The edit form shows the stored text, without the model's `AccessTranslation`.

## Options

laravel-translatable reads its settings from the environment: `TRANSLATABLE_FALLBACK_LOCALE`, `TRANSLATABLE_FALLBACK_ANY`, `TRANSLATABLE_ALLOW_NULL`, `TRANSLATABLE_ALLOW_EMPTY_STRING` and `APP_FALLBACK_LOCALE`. To set them in code instead, pass a function to `New`.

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

[MIT](../LICENSE)
