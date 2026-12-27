# Halogen Operations for Laravel Rust

See the queues, failed jobs, batches, workflows and scheduled tasks of your application in your [Halogen](https://halogenhq.dev) panel.

## Install

You need Halogen at the same version.

```shell
cargo add halogen-operations
```

Say who may see the pages, and who may retry, cancel and delete:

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

The pages show the work of every tenant, so allow only your own staff.

Add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_operations::Operations;

Panel::new(AdminPolicy::view_panel).plugin::<Operations>()
```

The plugin reads the tables that your application has already.

## The pages

| Page | What you see and do |
|---|---|
| Queues | How many jobs wait, are delayed and are running on each queue, and when the oldest one was queued. It refreshes every 10 seconds |
| Failed jobs | The jobs that failed for good. Open one to see its error. Retry or delete one, or a selection |
| Batches | Each batch's progress and failed jobs. Cancel a batch, or copy the `queue:retry-batch` command for its failed jobs |
| Workflows | The newest 500 runs, with their steps. Retry or cancel one |
| Schedule | Each scheduled task, with its last run, its next run and whether it's healthy. [Turn it on](#the-schedule-page) first |

The sidebar shows the number of failed jobs, and of scheduled tasks that failed or are late.

- A queue that can't be read has a red card. Your application's log has the error.
- SQS gives estimated counts, and doesn't tell when the oldest job was queued. The `sync` and `discard` connections keep no jobs, so they have no card.
- The run of a panel's own import has no **Retry** or **Cancel**. Its owner resumes it from the panel's notifications.

A job's payload and a workflow's input and output never show, since they may hold a token or a customer's data. An error can quote them, so it shows only on the page of its own job or run.

## Options

| Setter | What it does |
|---|---|
| `queues([("redis", "mail")])` | Shows these queues too, each with its connection. Without it, the page shows only the default connection's own queue |
| `schedule_monitor(monitor)` | Adds the Schedule page |
| `navigation_group("Administration")` | Puts the pages in this sidebar group instead of Operations |
| `cluster::<C>()` | Puts them in your cluster |

## The Schedule page

The page uses Spatie's [schedule monitor](https://spatie.be/docs/laravel-schedule-monitor-rust), which records each run of a task. Build one monitor with the tasks to follow, give it to the plugin, and register the same tasks with it as its documentation shows:

```rust
use halogen_operations::Operations;
use halogen_operations::spatie_schedule_monitor::{MonitoredTask, ScheduleMonitor};

pub fn monitor() -> ScheduleMonitor {
    let newsletter = MonitoredTask::new("newsletter", "0 7 * * *").expect("a cron expression");
    ScheduleMonitor::new([newsletter]).expect("each task has a name of its own")
}

Panel::new(AdminPolicy::view_panel).plugin_with(Operations::default().schedule_monitor(monitor()))
```

Create the monitor's tables in a migration of your own:

```rust
// database/migrations/2026_12_17_000000_create_schedule_monitor_tables.rs
use laravel::db::Connection;

pub async fn migrate(_connection: &Connection) -> laravel::Result<()> {
    crate::admin::monitor().migrate().await
}
```

Run `schedule-monitor:sync` after each deploy. Until then, a task shows as "Not synced".

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel::authorize_with`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `OperationsPolicy::view_any` | Opening the pages | `can_view_operations` |
| `OperationsPolicy::view` | Opening a job, a batch or a run, with its error | `can_view_operations` |
| `OperationsPolicy::delete` | Deleting failed jobs | `can_manage_operations` |
| `RetryJob::authorize` | Retrying a failed job | `can_manage_operations` |
| `RetryJobs::authorize` | Retrying a selection of them | `can_manage_operations` |
| `CancelBatch::authorize` | Cancelling a batch | `can_manage_operations` |
| `RetryRun::authorize` | Retrying a workflow run | `can_manage_operations` |
| `CancelRun::authorize` | Cancelling a workflow run | `can_manage_operations` |

`OperationsPolicy::create` and `OperationsPolicy::update` are in the list too, but nothing uses them.

If your panel has an [activity log](https://halogenhq.dev/rust/docs/0.x/resources/activity-log), it records who did each of these.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

```json
{
    "Failed jobs": "Trabajos fallidos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- The panel can't put a failed job back on the queue. Run the command that it shows.
- Failed jobs show only if your application keeps them in the database.
- Workflow runs older than the newest 500 aren't listed. Run `laravel workflow:list` to see them.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-operations |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](LICENSE)
