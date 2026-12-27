# Halogen Health for Laravel Rust

See the health checks of your application in your [Halogen](https://halogenhq.dev) panel and run them again, with Spatie's [laravel-health](https://spatie.be/docs/laravel-health-rust).

## Install

You need Halogen at the same version.

```shell
cargo add halogen-health
```

Say who may see the results and who may run the checks:

```rust
impl halogen_health::HealthUser for User {
    fn can_view_health(&self) -> bool {
        self.is_admin()
    }

    fn can_run_health_checks(&self) -> bool {
        self.is_admin()
    }
}
```

The checks are about the whole application, and a result can show an error of your services. Allow only your own staff, not the admins of a tenant.

Add the plugin to the panel with your checks, in `src/admin/mod.rs`:

```rust
use halogen_health::Health;
use halogen_health::spatie_health::Check;
use halogen_health::spatie_health::checks::{DebugModeCheck, UsedDiskSpaceCheck};

Panel::new(AdminPolicy::view_panel).plugin_with(
    Health::new(|health| {
        health.checks([
            DebugModeCheck::new().registered(),
            UsedDiskSpaceCheck::new().registered(),
        ])?;
        Ok(())
    })
    .navigation_group("Administration"),
)
```

[Spatie's documentation](https://spatie.be/docs/laravel-health-rust) lists all the checks.

Run `laravel migrate`, which creates the `health_history` table. The plugin registers laravel-health, so don't add its provider yourself.

## Schedule the checks

The page shows what the last run found, so run the checks every minute:

```rust
.with_schedule(|schedule, _| halogen_health::spatie_health::integration::register_schedule(schedule))
```

This also runs the heartbeats that the queue check and the schedule check need.

## The Health page

- Each check has a card with its last result.
- A table lists the runs of the last five days.
- **Run checks** runs every check and sends the same notifications as a scheduled run. Each user can do it five times a minute. While the checks are paused, it runs nothing and says so.

The sidebar and a card on the panel's home dashboard show how many checks need attention.

## Options

- `navigation_group("Administration")` puts the page in this sidebar group.
- `cluster::<C>()` puts it in your cluster instead.
- `widgets.without::<HealthSummary<User>>()` on your home dashboard removes the card.
- laravel-health reads its own settings from the environment, such as `HEALTH_NOTIFICATIONS_ENABLED` and `HEALTH_TO_ADDRESS`.

If you configure laravel-health's stores yourself, keep the database store among them. Without it, the table of runs is empty. The cards show the results of your first store.

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel::authorize_with`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `HealthPolicy::view` | Opening the page and seeing the dashboard's card | `can_view_health` |
| `RunHealthChecks::authorize` | **Run checks** | `can_run_health_checks` |

Don't name a policy of your own `HealthPolicy`. One ability would answer for both.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

```json
{
    "Run checks": "Ejecutar comprobaciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

The names and results of laravel-health's own checks are translated too, such as **Disk space used** for `UsedDiskSpaceCheck`. A check of your own shows its label and its message as you write them.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-health |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](LICENSE)
