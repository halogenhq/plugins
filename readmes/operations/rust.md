# halogen-operations

What an application does outside its requests, in a [Halogen](https://github.com/halogenhq/halogen) panel: how much waits on its queues, the jobs that failed for good, the batches, the runs of the workflows and the scheduled tasks. The [repository's README](https://github.com/halogenhq/halogen-operations#readme) says what each page shows, what it keeps out and where Rust and Go differ.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-operations
```

Say who sees the queued work and who changes it. The queue serves every tenant, so answer for your own staff:

```rust
impl halogen_operations::OperationsUser for User {
    fn can_view_operations(&self) -> bool {
        self.is_staff()
    }

    fn can_manage_operations(&self) -> bool {
        self.is_admin()
    }
}
```

Managing it forgets a failed job, cancels a batch or a run, and retries a run, which does its work again. A hook of `Panel::authorize_with` answers these checks first, by [their names](https://github.com/halogenhq/halogen-operations#who-sees-it), such as `OperationsPolicy::view_any`, which a role grants.

Then add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_operations::Operations;

Panel::new(AdminPolicy::view_panel).plugin::<Operations>()
```

The pages read the tables that your application has: the failed jobs and the batches where `config.queue` keeps them, and the runs in the workflows' store.

## Settings

| Setter | What it does |
|---|---|
| `navigation_group("Administration")` | Files the pages in your sidebar group, in place of Operations |
| `cluster::<C>()` | Files them in your cluster |
| `queues([("redis", "mail")])` | Counts the jobs of these queues too, each with its connection, beside the default connection's own |
| `schedule_monitor(monitor)` | Adds the Schedule page |

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/rust/docs/0.x/localization), which come before the plugin's:

```json
{
    "Failed jobs": "Trabajos fallidos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## The Schedule page

Build one monitor, give it to the plugin and register your tasks with it, as [its documentation](https://spatie.be/docs/laravel-schedule-monitor-rust) describes:

```rust
use halogen_operations::Operations;
use halogen_operations::spatie_schedule_monitor::{MonitoredTask, ScheduleMonitor};

pub fn monitor() -> ScheduleMonitor {
    let newsletter = MonitoredTask::new("newsletter", "0 7 * * *").expect("a cron expression");
    ScheduleMonitor::new([newsletter]).expect("each task has a name of its own")
}

Panel::new(AdminPolicy::view_panel).plugin_with(Operations::default().schedule_monitor(monitor()))
```

The plugin brings the monitor's service provider, with its commands. Create its tables from a migration of your own, which takes the connection rather than a transaction, since MySQL commits a transaction at the first table it creates:

```rust
// database/migrations/2026_12_17_000000_create_schedule_monitor_tables.rs
use laravel::db::Connection;

pub async fn migrate(_connection: &Connection) -> laravel::Result<()> {
    crate::admin::monitor().migrate().await
}
```

Run `schedule-monitor:sync` after each deploy: until then, a task is "Not synced" and the sidebar counts it.

## Compatibility

| halogen | halogen-operations |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on each of these Halogen releases.

## Development

The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/operations cargo test
DATABASE_URL=mysql://root@127.0.0.1/operations cargo test
DATABASE_URL=mariadb://root@127.0.0.1/operations cargo test
```

halogen enables laravel-rust's `database` feature, which compiles only beside a driver, and leaves the driver to the application. The tests take SQLite's, PostgreSQL's and MySQL's, which serves MariaDB too, from the dev-dependencies, and a check of the crate alone takes SQLite's through the `database-sqlite` feature, as its workflows and docs.rs do.

## License

Licensed under the [MIT license](LICENSE).
