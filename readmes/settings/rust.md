# Halogen Settings for Laravel Rust

Keep your application's settings in a typed struct, edit them on a page of your [Halogen](https://halogenhq.dev) panel and read them in your code with one call.

## Install

You need Halogen at the same version.

```shell
cargo add halogen-settings
```

Add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_settings::Settings;

Panel::new(AdminPolicy::view_panel).plugin::<Settings>()
```

Then run `migrate`, which creates the `halogen_settings` table.

## Describe a group of settings

A group is a struct that derives `halogen::Input`. `Default` holds its values until someone saves the page, and `NAME` is its key in the table:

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

You can add a field later without a migration. It has its default until someone saves another value. If you remove a field, its value stays in the table, so you can roll a release back.

A nested struct or enum that isn't an `Input` derives `schemars::JsonSchema`.

## Edit it on a page

Give a page the group's `Store`. The page has its own policy, form and actions:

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

Add the page to the panel:

```rust
Panel::new(AdminPolicy::view_panel).plugin::<Settings>().page::<PaymentsPage>()
```

If two people save at the same time, the second save doesn't overwrite the first. The form brings in the other person's changes, and asks which value to keep in a field that both changed.

## Read it in your code

```rust
use halogen_settings::Group;

let payments = PaymentSettings::load().await?;
let client = Gateway::new(&payments.provider, payments.api_key.expose());
```

`load` reads from the cache, at most once in a request. A save on the page updates the cache.

To change a group from your code, call `save` on it.

## Keep a secret

Use `Secret` for an API key or a password:

- The page never sends it to the browser. A blank input keeps the stored one.
- It's encrypted with your application's key, in the table and in the cache. After you change the key, `APP_PREVIOUS_KEYS` still reads it.
- The activity log hides it.
- Your code reads it with `expose()`.

## Tenants

`TenantStore` gives each tenant its own values, which start from the defaults:

```rust
#[halogen::page(policy = PublicationPolicy::view_settings, store = TenantStore<PaymentSettings, Publication>)]
impl halogen::Page for PublicationPaymentsPage {
    // ..
}
```

In your code, `load_tenant(publication.id)` reads a tenant's group and `save_tenant` writes it. The page's store returns an error when the request has no tenant.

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

[MIT](LICENSE)
