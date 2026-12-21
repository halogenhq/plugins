# halogen-translatable

A [Halogen](https://github.com/halogenhq/halogen) panel's translatable fields, columns and entries over Spatie's [laravel-translatable-go](https://github.com/spatie/laravel-translatable-go). Each locale's value goes through the model's own mutator, accessor and fallback, and the package's `TranslationHasBeenSetEvent` reaches your listeners.

## Installation

The module requires Halogen 0.5 on Laravel 0.4:

```shell
go get github.com/halogenhq/halogen-translatable/go@v0.1.0
```

Make the model translatable as the package's README says: a `db.JSON[any]` field for each translatable attribute, and the `translatable.Model` methods, `TranslatableAttributes`, `TranslationAttribute` and `SetTranslationAttribute`, on its pointer. Set the field to a new value in `SetTranslationAttribute` rather than change its map in place, since Halogen hands the package a copy of the stored record.

Then name the panel's content locales and add the plugin, in `admin/panel.go`:

```go
import translatable "github.com/halogenhq/halogen-translatable/go"

halogen.NewPanel("admin", viewPanel).
	ContentLocale("en", "English").
	ContentLocale("vi", "Tiếng Việt").
	Plugins(translatable.New[models.User]())
```

Mark the fields, columns and entries over those fields with `Translatable`, as Halogen's [guide](https://github.com/halogenhq/halogen/blob/main/docs/go/forms/translatable-fields.md) shows. The plugin installs the package with its settings, so your application lists no package of it, and `New` takes functions that change them after the environment's. A panel that gives its own `TranslationDriver` beside the plugin fails to boot, and so does a translatable field over a column that its model's `TranslatableAttributes` leaves out.

## What a save does

Halogen hands the plugin each locale that a save changes, and the plugin sets it with the package's `SetTranslation`, or removes a blank one with `ForgetTranslation`:

- The model's `MutateTranslation` runs on the value, and the package dispatches `TranslationHasBeenSetEvent`.
- A locale whose value is unchanged isn't set again, so the mutator never runs twice on a value that it gave.
- A locale that the panel doesn't list keeps its value, such as `fr` that another part of your application wrote.
- The package removes a locale by setting the ones that stay again, so their events come again too.

A create sets the locales on the new record after the resource's `BeforeCreate`, before it inserts the record, so a replaced create and the model's create events see them. An edit sets them after `BeforeSave`, on a copy of the stored record, and a replaced save receives them among its values.

## What a list shows

A list, the View page and an export read each value with the package's `GetTranslation`, through the model's `AccessTranslation`. A list and the View page fall back as the package does: to the model's `TranslationFallbackLocale`, else `TRANSLATABLE_FALLBACK_LOCALE`, which defaults to `APP_FALLBACK_LOCALE`, then with `TRANSLATABLE_FALLBACK_ANY` to the first locale that the record holds. They mark a value that came from another locale with it. A model whose `UseTranslationFallback` is `false` shows no fallback. An export writes each locale's value without one. The edit form shows what the column stores, since the accessor's output saved back would go through the mutator.

A search looks in the shown locale and in the package's fallback, since it reads no record and so no model's own fallback.

## Configuration

The package reads its settings from the environment: `TRANSLATABLE_FALLBACK_LOCALE`, `TRANSLATABLE_FALLBACK_ANY`, `TRANSLATABLE_ALLOW_NULL`, `TRANSLATABLE_ALLOW_EMPTY_STRING` and `APP_FALLBACK_LOCALE`, which its README describes.

## Compatibility

| halogen | halogen-translatable |
|---|---|
| 0.5 | 0.1 |

## Development

The tests run on SQLite in memory, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/translatable go test ./...
DATABASE_URL=mysql://root@127.0.0.1/translatable go test ./...
DATABASE_URL=mariadb://root@127.0.0.1/translatable go test ./...
```

## License

Licensed under the [MIT license](../LICENSE).
