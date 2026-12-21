# halogen-settings for Laravel for Go

Typed groups of settings for a [Halogen](https://github.com/halogenhq/halogen) panel's settings page and your application's own code, in one table behind the application's cache, with their secrets encrypted.

## Installation

The module requires Halogen 0.5 on Laravel 0.4:

```shell
go get github.com/halogenhq/halogen-settings/go@v0.1.0
```

List the plugin on the panel. It brings the `halogen_settings` table's migration, which `migrate` runs with yours:

```go
halogen.NewPanel("admin", policies.ViewPanel).Plugins(settings.New[models.User]())
```

## A group

A group is a struct of yours, with a `Group` method that names it and an optional `Defaults`:

```go
type PaymentSettings struct {
	Provider string      `json:"provider"`
	APIKey   form.Secret `json:"api_key"`
}

func (PaymentSettings) Group() string { return "payments" }

func (PaymentSettings) Defaults() PaymentSettings { return PaymentSettings{Provider: "stripe"} }
```

The group is one row, whose values are the struct's JSON. A field that the row doesn't hold keeps its default, in a nested struct too, so a field that you add needs no migration. A value that the struct doesn't declare stays in the row, for a release that you roll back.

A `form.Secret` is stored encrypted with the application's key, in the table and in the cache, and decrypted with a key of `APP_PREVIOUS_KEYS` too. Your code reads it with `Expose`.

## The page

A schema page edits the group through its `Store`, and keeps its own policy, form and actions:

```go
halogen.NewPage[PaymentSettings]("Payments", policies.ViewSettings).
	Form(func(s *PaymentSettings) *form.Form {
		return form.New(form.NewTextInput(&s.Provider), form.NewTextInput(&s.APIKey))
	}).
	SubmitFor(policies.UpdateSettings).
	Store(settings.Store[PaymentSettings, models.User]())
```

The page reads the group's row, never the cache, and each save is checked against the row's revision, read with the row locked. A save that another overtook writes nothing, and the form merges the other save's values with the user's. The page never sends the key to the browser, a blank input keeps it, and the activity log records each save with the key masked.

## Tenants

Under a panel with tenants, `TenantStore` gives each tenant a group of its own, which starts from the struct's defaults:

```go
Store(settings.TenantStore[PaymentSettings, models.User, int64]())
```

Its last type is the tenant's key, an integer or a string, since Halogen's Go tenancy hands a plugin the request's tenant by its key, where the crate's `TenantStore` names the tenant's model. A request under no tenant is an error, and reads and writes no group.

`Store` on a panel with tenants edits the application's group, which every tenant shares. Give its page a policy that admits the application's own staff alone, never a tenant's admin.

## In your code

```go
payments, err := settings.Load[PaymentSettings](ctx)
if err != nil {
	return err
}
client := gateway.New(payments.Provider, payments.APIKey.Expose())
```

`Load` reads the group from the cache, once a request, and the database only when the cache lacks it. A save puts the group in the cache once its transaction commits, and a read fills a missing entry without replacing one, so a read that raced a save can't bring old values back. A cache that refuses the save's entry is reported, and the save stands.

`settings.LoadTenant[PaymentSettings](ctx, publication.ID)` reads a tenant's group, and `Save` and `SaveTenant` write one.

## Compatibility

| github.com/halogenhq/halogen-settings/go | halogenhq.dev/halogen |
|---|---|
| v0.1 | v0.5 |

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on the version that `go.mod` requires.

## Development

The tests run on SQLite in memory, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/settings go test ./...
DATABASE_URL=mysql://root@127.0.0.1/settings go test ./...
DATABASE_URL=mariadb://root@127.0.0.1/settings go test ./...
```

## License

Licensed under the [MIT license](../LICENSE).
