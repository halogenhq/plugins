# Halogen Feature Flags for Laravel Rust

See whom each of your application's [feature flags](https://laravel.com/rust/docs/0.x/feature-flags) is on for, and turn them on and off, in your [Halogen](https://halogenhq.dev) panel.

## Install

You need Halogen at the same version, and Laravel's table of feature flags.

```shell
cargo add halogen-feature-flags
```

If your application has no such table yet, add its migration in `database/migrations/2026_01_01_000000_create_features_table.rs` and run `laravel migrate`:

```rust
laravel::feature::table!();
```

Say who may see the flags and who may change them:

```rust
impl halogen_feature_flags::FeatureFlagsUser for User {
    fn can_view_feature_flags(&self) -> bool {
        self.is_staff()
    }

    fn can_manage_feature_flags(&self) -> bool {
        self.is_admin()
    }
}
```

The flags serve every tenant, so allow only your own staff.

Add the plugin to the panel, in `src/admin/mod.rs`, and name the model that your flags are for:

```rust
use halogen_feature_flags::FeatureFlags;

Panel::new(AdminPolicy::view_panel).plugin_with(FeatureFlags::default().feature_scope(User::email))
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
| `feature_scope(column)` | Turns flags on and off for the records of the column's model. Call it once for each model |
| `navigation_group("Administration")` | Puts the page in this sidebar group instead of Operations |
| `cluster::<C>()` | Puts it in your cluster |

If some flags are for users and others for teams, name both models:

```rust
FeatureFlags::default().feature_scope(User::email).feature_scope(Team::name)
```

A model that isn't a user, such as the team, implements [`HasFeatures`](https://laravel.com/rust/docs/0.x/feature-flags).

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel::authorize_with`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `FeatureFlagsPolicy::view_any` | Opening Feature flags | `can_view_feature_flags` |
| `FeatureFlagsPolicy::view` | Opening a flag, with its stored values | `can_view_feature_flags` |
| `TurnOn::authorize`, `TurnOff::authorize`, `Forget::authorize` | Changing a flag for the whole application | `can_manage_feature_flags` |
| `TurnOnFor::authorize`, `TurnOffFor::authorize` | Changing a flag for the one that you pick | `can_manage_feature_flags` |
| `TurnOnStored::authorize`, `TurnOffStored::authorize`, `ForgetStored::authorize` | Changing every stored value of a flag | `can_manage_feature_flags` |
| `TurnValueOn::authorize`, `TurnValueOff::authorize`, `ForgetValue::authorize` | Changing one stored value | `can_manage_feature_flags` |

If your panel has an [activity log](https://halogenhq.dev/rust/docs/0.x/resources/activity-log), it records who changed which flag, for whom, and what it was before.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

```json
{
    "Feature flags": "Funciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- **A flag with other values,** such as the name of a variant, is only shown. Change it in your code.
- **If you name several models,** the search finds the records of each. Picking one that the flag isn't for is refused.
- **A model whose `feature_key` stores something else than its key** shows what it stores, in place of the record's title.
- **A store of your own** can't list its values, so the page shows the flags without them. You can still turn a flag on or off. The `memory` store belongs to one process, so there is nothing to change.

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
