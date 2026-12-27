# Halogen Operations for Laravel PHP

Follow your application's queues, failed jobs, batches and scheduled tasks in a [Halogen](https://halogenhq.dev) panel.

## Install

You need Halogen at the same version.

```shell
composer require halogen/operations
```

Say who may see the queued work and who may change it, in a service provider:

```php
use Illuminate\Support\Facades\Gate;

public function boot(): void
{
    Gate::define('viewOperations', fn (User $user): bool => $user->isStaff());
    Gate::define('manageOperations', fn (User $user): bool => $user->isAdmin());
}
```

Nobody sees the pages until you define them. The queues serve every tenant, so allow only your own staff.

Add the plugin to the panel, in its provider:

```php
use Halogen\Operations\Operations;

return Panel::make('admin')
    ->plugins([Operations::make()]);
```

A Laravel application starts with the tables of the failed jobs and the batches. If yours doesn't have them, run `php artisan make:queue-failed-table`, `php artisan make:queue-batches-table` and `php artisan migrate`.

## The pages

| Page | What you see and do |
|---|---|
| Queues | How many jobs wait, are delayed and are running on each queue, on any of Laravel's queue drivers. It refreshes every 10 seconds |
| Failed jobs | The jobs that failed for good. Open one to see its error. Retry or delete one, or a selection |
| Batches | Each batch's progress and failed jobs. Cancel a batch, or retry its failed jobs |
| Schedule | Each scheduled task, with its last run, its next run and whether it's healthy. [Turn it on](#the-schedule-page) first |

The sidebar shows the number of failed jobs, and of scheduled tasks that failed or are late.

- A retry puts the job back on its own queue with all its tries. If two people retry one job at once, it's queued once.
- Cancelling a batch stops only the jobs that [check for it](https://laravel.com/docs/queues#cancelling-batches).
- Laravel cancels a batch when a job fails, unless the batch [allows failures](https://laravel.com/docs/queues#allowing-failures). A job with the `SkipIfBatchCancelled` middleware does nothing in a cancelled batch, even when you retry it.

A job's payload never shows, since it may hold a token or a customer's data. An error can quote it, so it shows only on the page of its own job.

## Options

| Setter | What it does |
|---|---|
| `queues(['redis:mail', 'redis:images'])` | Shows these queues too, named as in `queue:monitor`. Without it, the page shows only the default connection's own queue |
| `scheduleMonitor()` | Adds the Schedule page |
| `horizon()` | Leaves out Queues, Failed jobs and Batches, for an application with [Horizon](#with-horizon) |
| `navigationGroup('Administration')` | Puts the pages in this sidebar group instead of Operations |
| `cluster(BackOfficeCluster::class)` | Puts them in your cluster |

## The Schedule page

The page uses Spatie's [laravel-schedule-monitor](https://github.com/spatie/laravel-schedule-monitor), which records each run of a task:

```shell
composer require spatie/laravel-schedule-monitor
php artisan vendor:publish --provider="Spatie\ScheduleMonitor\ScheduleMonitorServiceProvider" --tag="schedule-monitor-migrations"
php artisan migrate
php artisan schedule-monitor:sync
```

Then add the page with `Operations::make()->scheduleMonitor()`.

Run `schedule-monitor:sync` after each deploy. Until then, a task shows as "Not synced".

## With Horizon

If [Horizon](https://laravel.com/docs/horizon) runs all your queues, let its dashboard show them, and link to it from the panel:

```php
use Halogen\Navigation\NavigationItem;
use Halogen\Schema\Icon;

return Panel::make('admin')
    ->plugins([Operations::make()->horizon()->scheduleMonitor()])
    ->navigationItems([
        NavigationItem::make('Horizon')
            ->url('/horizon')
            ->icon(Icon::Layers)
            ->visibleFor('viewHorizon')
            ->openUrlInNewTab(),
    ]);
```

Keep the plugin's pages if another driver than Redis runs some of your queues, or if your panel's users can't open Horizon.

## Roles

If you give abilities to roles with [Halogen Permissions](https://halogenhq.dev/plugins/permissions), these are the plugin's. The gate still has to allow the user too.

| Ability | Allows | Your gate's ability |
|---|---|---|
| `Gate::view_operations` | Opening Queues and Schedule | `viewOperations` |
| `OperationsPolicy::view_any` | Opening Failed jobs and Batches | `viewOperations` |
| `OperationsPolicy::view` | Opening a job or a batch, with its error | `viewOperations` |
| `OperationsPolicy::delete` | Deleting failed jobs | `manageOperations` |
| `OperationsPolicy::retry` | Retrying a failed job, or a batch's | `manageOperations` |
| `OperationsPolicy::cancel` | Cancelling a batch | `manageOperations` |

If your panel has an [activity log](https://halogenhq.dev/php/docs/0.x/resources/activity-log), it records who did each of these.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "Failed jobs": "Trabajos fallidos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- The `sync`, `deferred` and `background` connections keep no jobs, so they have no card.
- If your batches are in DynamoDB, the page lists the newest 500.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/operations |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
