# halogen-health

The application's health checks on a page of a [Halogen](https://github.com/halogenhq/halogen) panel, over Spatie's [laravel-health](https://spatie.be/docs/laravel-health-rust). Each check has a card with its last result, a table keeps the runs before it, and **Run checks** runs them again. The sidebar counts the checks that need attention, and so does a card on the home dashboard.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-health
```

Say who sees the results, which name your services and may quote their errors, and who runs the checks:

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

The checks are the whole application's, whatever the panel's tenant, so answer for your own staff, never for a tenant's admin.

Then add the plugin to the panel with your checks, in `src/admin/mod.rs`:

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

The panel brings laravel-health's service provider, with its commands and its `health_history` table, so your application lists no provider of it. Run `laravel migrate` to create the table.

## Grant the checks to roles

The panel lists the plugin's checks among its abilities, under the names that a roles plugin keeps its grants by. The Go module gives them the same names.

| Ability | Decides | Asks |
|---|---|---|
| `HealthPolicy::view` | Who opens the Health page and sees the home dashboard's card | `can_view_health` |
| `RunHealthChecks::authorize` | Who runs **Run checks** | `can_run_health_checks` |

`Panel::abilities` lists `HealthPolicy::view` twice, for the panel, whose home dashboard shows the card, and for the Health page, with `RunHealthChecks::authorize` under the page. The panel's `authorize_with` hooks answer each check before `HealthUser` does, so a role that holds `HealthPolicy::view` opens the page whatever `can_view_health` says.

The names are the plugin's: give a check of your own an owner other than `HealthPolicy`, since one grant would answer both.

## Schedule the checks

The page shows what the last run found. Schedule the runs in your application:

```rust
.with_schedule(|schedule, _| halogen_health::spatie_health::integration::register_schedule(schedule))
```

This runs `health:check` each minute, with the heartbeats that the queue's and the schedule's checks read.

## Run the checks from the page

**Run checks** runs every check and keeps the run, as `health:check` does, and sends the same notifications. Each user runs it five times a minute at most, since each run calls every check, and a sixth run waits with a toast that says how long. A run while the checks are paused says so, and runs nothing. A run that fails, such as one whose store refuses its results, is reported to your application's error reporting, and its toast says that the checks didn't finish.

## Configuration

laravel-health reads its settings from the environment, such as `HEALTH_NOTIFICATIONS_ENABLED` and `HEALTH_TO_ADDRESS`, and its [documentation](https://spatie.be/docs/laravel-health-rust) lists them with the checks.

The table of runs reads `health_history`, the table of laravel-health's database store, which is its first store unless you configure others, and keeps five days. With stores of your own and none of them the database store, the table is empty, and the cards show what your first store holds.

`Health::cluster::<C>()` files the page in a cluster instead of a sidebar group. A home dashboard leaves the card out with `widgets.without::<HealthSummary<User>>()`.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/rust/docs/0.x/localization), which come before the plugin's:

```json
{
    "Run checks": "Ejecutar comprobaciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

A check that laravel-health builds in shows its name and what it finds in the reader's language, such as **Disk space used** and **The disk is almost full (82% used).** for `UsedDiskSpaceCheck`. A check that you label shows its label. A check that you name, and a check of your own, shows the label that it registers with and what it finds in its own words.

## Compatibility

| halogen | halogen-health |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on each Halogen release that the crate allows. The check signs in `CheckUser`, which sees the results and runs the checks.

## Development

The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/health cargo test
DATABASE_URL=mysql://root@127.0.0.1/health cargo test
DATABASE_URL=mariadb://root@127.0.0.1/health cargo test
```

halogen enables laravel-rust's `database` feature, which compiles only beside a driver, and leaves the driver to the application. The tests take SQLite's, PostgreSQL's and MySQL's, which serves MariaDB too, from the dev-dependencies, and a check of the crate alone takes SQLite's through the `database-sqlite` feature, as its workflows and docs.rs do.

## License

Licensed under the [MIT license](LICENSE).
