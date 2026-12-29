# Halogen Feature Flags for Laravel Go

See whom each of your application's [feature flags](https://laravel.com/go/docs/0.x/feature-flags) is on for, and turn them on and off, in your [Halogen](https://halogenhq.dev) panel.

## Install

You need Halogen at the same version, and Laravel's table of feature flags.

```shell
go get github.com/halogenhq/halogen-feature-flags/go
```

If your application has no such table yet, add its migration in `database/migrations/migrations.go` and run `laravel migrate`:

```go
{Name: "2026_01_01_000000_create_features_table", Run: feature.CreateTable},
```

Say who may see the flags and who may change them:

```go
func (u User) CanViewFeatureFlags() bool   { return u.IsStaff() }
func (u User) CanManageFeatureFlags() bool { return u.IsAdmin() }
```

The flags serve every tenant, so allow only your own staff.

Add the plugin to the panel, in `admin/panel.go`, and name the model that your flags are for:

```go
import featureflags "github.com/halogenhq/halogen-feature-flags/go"

halogen.NewPanel("admin", viewPanel).
	Plugins(featureflags.New[models.User]().
		FeatureScope(func(u *models.User) *string { return &u.Email }))
```

Your team finds a user by the column that you give, so choose one that they know, such as the email. The panel needs a resource of the model, and offers only the records that the person may view.

## The pages

**Feature flags** lists every flag that your code defines:

| Column | What it shows |
|---|---|
| Flag | Its name |
| For | Whom it can be on for: a model, or the whole application |
| State | On, Off, On for some, Not checked yet, or Other for a flag with values of its own |
| On, Off | How many stored values are on and off |

Open a flag to see each stored value, the newest change first. Looking at a flag never checks it, so it stores nothing.

| Action | What it does |
|---|---|
| Turn on for…, Turn off for… | Stores the value for the one that you pick |
| Turn on, Turn off | On a row, changes one stored value. On a flag for the whole application, changes the flag |
| Turn on for all stored, Turn off for all stored | Changes every stored value of the flag |
| Forget | Removes the stored value, so the flag's rule decides again at the next check |

**Laravel stores a value the first time that it checks a flag for someone.** "All stored" changes those values. Anyone who hasn't been checked yet still gets the flag's rule, so change the rule in your code to turn a flag on for everybody.

## Options

| Setter | What it does |
|---|---|
| `FeatureScope(column)` | Turns flags on and off for the records of the column's model. Call it once for each model |
| `NavigationGroup("Administration")` | Puts the page in this sidebar group instead of Operations |
| `Cluster(cluster)` | Puts it in your cluster |

If some flags are for users and others for teams, name both models:

```go
featureflags.New[models.User]().
	FeatureScope(func(u *models.User) *string { return &u.Email }).
	FeatureScope(func(t *models.Team) *string { return &t.Name })
```

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel.AuthorizeFunc`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `FeatureFlagsPolicy::view_any` | Opening Feature flags | `CanViewFeatureFlags` |
| `FeatureFlagsPolicy::view` | Opening a flag, with its stored values | `CanViewFeatureFlags` |
| `TurnOn::authorize`, `TurnOff::authorize`, `Forget::authorize` | Changing a flag for the whole application | `CanManageFeatureFlags` |
| `TurnOnFor::authorize`, `TurnOffFor::authorize` | Changing a flag for the one that you pick | `CanManageFeatureFlags` |
| `TurnOnStored::authorize`, `TurnOffStored::authorize`, `ForgetStored::authorize` | Changing every stored value of a flag | `CanManageFeatureFlags` |
| `TurnValueOn::authorize`, `TurnValueOff::authorize`, `ForgetValue::authorize` | Changing one stored value | `CanManageFeatureFlags` |

If your panel has an [activity log](https://halogenhq.dev/go/docs/0.x/resources/activity-log), it records who changed which flag, for whom, and what it was before.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

```json
{
    "Feature flags": "Funciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- **A flag with other values,** such as the name of a variant, is only shown. Change it in your code.
- **If you name several models,** the search finds the records of each. Picking one that the flag isn't for is refused.
- **A model whose `FeatureScope` stores something else than its key** shows what it stores, in place of the record's title.
- **A flag with a `Before` function** can answer without the stored value. The page shows only what is stored.
- **A store of your own** can't list its values, so the page shows the flags without them. You can still turn a flag on or off. The `memory` store belongs to one process, so there is nothing to change.
- **A store that you set in `Options.FeatureStore`** isn't in the configuration, so the page takes it for the database. Register it with `Registrar.FeatureStore` and name it in `FEATURE_STORE` instead.

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
