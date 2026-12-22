# halogen-settings

Typed groups of settings for a [Halogen](https://github.com/halogenhq/halogen) panel's settings page and your application's own code, in one table behind the application's cache, with their secrets encrypted.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-settings
```

Add the plugin to the panel, in `src/admin/mod.rs`. It brings the `halogen_settings` table's migration, which `migrate` runs with yours:

```rust
use halogen_settings::Settings;

Panel::new(AdminPolicy::view_panel).plugin::<Settings>()
```

## A group

A group is a struct of yours that derives `halogen::Input`, with its defaults in `Default`:

```rust
use halogen::Input;
use halogen::form::Secret;
use serde::{Deserialize, Serialize};

#[derive(Input, Serialize, Deserialize)]
pub struct PaymentSettings {
    pub provider: String,
    pub api_key: Secret,
}

impl Default for PaymentSettings {
    fn default() -> Self {
        Self { provider: "stripe".to_owned(), api_key: Secret::default() }
    }
}

impl halogen_settings::Group for PaymentSettings {
    const NAME: &'static str = "payments";
}
```

The group is one row, whose values are the struct's JSON. A field that the row doesn't hold takes its default, in a nested struct too, so a field that you add needs no migration. A value that the struct doesn't declare stays in the row, for a release that you roll back.

A `Secret` is stored encrypted with the application's key, in the table and in the cache, and decrypted with a key of `APP_PREVIOUS_KEYS` too, wherever the group holds it: under an `Option`, in a list, in a tuple, in a map, in an enum or in a nested struct. A nested struct or enum that isn't an `Input` derives `schemars::JsonSchema`, as `Input` asks of such a member. Your code reads a secret with `expose()`.

## The page

A schema page edits the group through its `Store`, and keeps its own policy, form and actions:

```rust
use halogen::form::{Form, TextInput};
use halogen_settings::Store;

#[halogen::page(policy = AdminPolicy::view_settings, store = Store<PaymentSettings>)]
impl halogen::Page for PaymentsPage {
    fn components(form: Form<PaymentSettings>) -> Form<PaymentSettings> {
        form.components((TextInput::new(PaymentSettings::provider), TextInput::new(PaymentSettings::api_key)))
    }

    async fn authorize_submit(user: &User) -> laravel::Result<Access> {
        Ok(AdminPolicy::update_settings(user))
    }
}
```

The page reads the group's row, never the cache, and each save is checked against the row's revision, read with the row locked. A save that another overtook writes nothing, and the form merges the other save's values with the user's. The page never sends the key to the browser, a blank input keeps it, and the activity log records each save with the key masked.

## Tenants

Under a panel with tenants, `TenantStore` gives each tenant a group of its own, which starts from the struct's defaults:

```rust
#[halogen::page(policy = PublicationPolicy::view_settings, store = TenantStore<PaymentSettings, Publication>)]
impl halogen::Page for PublicationPaymentsPage {
    // ..
}
```

A request under no tenant is an error, and reads and writes no group.

`Store` on a panel with tenants edits the application's group, which every tenant shares. Give its page a policy that admits the application's own staff alone, never a tenant's admin.

## In your code

```rust
use halogen_settings::Group;

let payments = PaymentSettings::load().await?;
let client = Gateway::new(&payments.provider, payments.api_key.expose());
```

`load` reads the group from the cache, once a request, and the database only when the cache lacks it. A save puts the group in the cache once its transaction commits, and a read fills a missing entry without replacing one, so a read that raced a save can't bring old values back. A cache that refuses the save's entry is reported, and the save stands.

`load_tenant(publication.id)` reads a tenant's group, and `save` and `save_tenant` write one.

## Compatibility

| halogen | halogen-settings |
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
DATABASE_URL=postgres://127.0.0.1/settings cargo test
DATABASE_URL=mysql://root@127.0.0.1/settings cargo test
DATABASE_URL=mariadb://root@127.0.0.1/settings cargo test
```

halogen enables laravel-rust's `database` feature, which compiles only beside a driver, and leaves the driver to the application. The tests take SQLite's, PostgreSQL's and MySQL's, which serves MariaDB too, from the dev-dependencies, and a check of the crate alone takes SQLite's through the `database-sqlite` feature, as its workflows and docs.rs do.

## License

Licensed under the [MIT license](LICENSE).
