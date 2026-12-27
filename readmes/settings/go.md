# Halogen Settings for Laravel Go

Keep your application's settings in a typed struct, edit them on a page of your [Halogen](https://halogenhq.dev) panel and read them in your code with one call.

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-settings/go
```

Add the plugin to the panel, in `admin/panel.go`:

```go
import settings "github.com/halogenhq/halogen-settings/go"

halogen.NewPanel("admin", policies.ViewPanel).Plugins(settings.New[models.User]())
```

Then run `migrate`, which creates the `halogen_settings` table.

## Describe a group of settings

A group is a struct with a `Group` method, which returns its key in the table. `Defaults` is optional and holds its values until someone saves the page:

```go
type PaymentSettings struct {
	Provider string      `json:"provider"`
	APIKey   form.Secret `json:"api_key"`
}

func (PaymentSettings) Group() string { return "payments" }

func (PaymentSettings) Defaults() PaymentSettings { return PaymentSettings{Provider: "stripe"} }
```

You can add a field later without a migration. It has its default until someone saves another value. If you remove a field, its value stays in the table, so you can roll a release back.

## Edit it on a page

Give a page the group's `Store`. The page has its own policy, form and actions:

```go
halogen.NewPage[PaymentSettings]("Payments", policies.ViewSettings).
	Form(func(s *PaymentSettings) *form.Form {
		return form.New(form.NewTextInput(&s.Provider), form.NewTextInput(&s.APIKey))
	}).
	SubmitFor(policies.UpdateSettings).
	Store(settings.Store[PaymentSettings, models.User]())
```

Pass the page to your panel's `Pages`.

If two people save at the same time, the second save doesn't overwrite the first. The form brings in the other person's changes, and asks which value to keep in a field that both changed.

## Read it in your code

```go
payments, err := settings.Load[PaymentSettings](ctx)
if err != nil {
	return err
}
client := gateway.New(payments.Provider, payments.APIKey.Expose())
```

`Load` reads from the cache, at most once in a request. A save on the page updates the cache.

To change a group from your code, call `settings.Save`.

## Keep a secret

Use `form.Secret` for an API key or a password:

- The page never sends it to the browser. A blank input keeps the stored one.
- It's encrypted with your application's key, in the table and in the cache. After you change the key, `APP_PREVIOUS_KEYS` still reads it.
- The activity log hides it.
- Your code reads it with `Expose`.

## Tenants

`TenantStore` gives each tenant its own values, which start from the defaults:

```go
Store(settings.TenantStore[PaymentSettings, models.User, int64]())
```

The last type is the tenant's key, an integer or a string.

In your code, `settings.LoadTenant[PaymentSettings](ctx, publication.ID)` reads a tenant's group and `SaveTenant` writes it. The page's store returns an error when the request has no tenant.

`Store` keeps one set of values for the whole application, on a panel with tenants too. Open such a page only to your own staff, since a change there applies to every tenant.

## Limits

The page's data isn't in the panel's API or in its MCP server.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-settings |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
