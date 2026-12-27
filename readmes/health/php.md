# Halogen Health for Laravel PHP

See your application's health checks in a [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-health](https://spatie.be/docs/laravel-health).

## Install

You need Halogen at the same version.

```shell
composer require halogen/health
php artisan vendor:publish --tag="health-migrations"
php artisan migrate
```

Register your checks, and say who may see the results and who may run the checks, in a service provider:

```php
use Illuminate\Support\Facades\Gate;
use Spatie\Health\Checks\Checks\DebugModeCheck;
use Spatie\Health\Checks\Checks\UsedDiskSpaceCheck;
use Spatie\Health\Facades\Health;

public function boot(): void
{
    Health::checks([
        DebugModeCheck::new(),
        UsedDiskSpaceCheck::new(),
    ]);

    Gate::define('viewHealth', fn (User $user): bool => $user->isAdmin());
    Gate::define('runHealthChecks', fn (User $user): bool => $user->isAdmin());
}
```

Nobody sees the page until you define them. The checks are about the whole application, not one tenant, so allow only your own staff.

Add the plugin to the panel, in its provider:

```php
use Halogen\Health\Health;

return Panel::make('admin')
    ->plugins([Health::make()->navigationGroup('Administration')]);
```

## Schedule the checks

The page shows what the last run found. Schedule the runs in `routes/console.php`:

```php
use Illuminate\Support\Facades\Schedule;
use Spatie\Health\Commands\RunHealthChecksCommand;

Schedule::command(RunHealthChecksCommand::class)->everyMinute();
```

The checks of the queue and of the schedule need another command each. [laravel-health's documentation](https://spatie.be/docs/laravel-health) lists them.

## The Health page

- **A card for each check** shows its last result.
- **Past runs** lists the runs of the last five days.
- **Run checks** runs every check, keeps the result and sends the same notifications as `health:check`. A user can press it five times a minute. The checks run in the request, so keep them short.

The sidebar shows the number of checks that need attention, and so does a card on the panel's home dashboard. A dashboard with `withoutPanelWidgets()` that returns `[HealthSummary::class]` leaves the card out.

If a run fails, its toast says so, and the error goes to your application's exception handler.

## Options

| Setter | What it does |
|---|---|
| `navigationGroup('Administration')` | Puts the page in this sidebar group |
| `cluster(OperationsCluster::class)` | Puts it in your cluster instead |

laravel-health has its own settings in `config/health.php`. To write the file, run `php artisan vendor:publish --tag="health-config"`.

**Past runs** reads the table of laravel-health's database store. If you use only other stores, it's empty, and the cards show what your first store holds.

## Roles

If you give abilities to roles with [Halogen Permissions](https://halogenhq.dev/plugins/permissions), these are the plugin's. The gate still has to allow the user too.

| Ability | Allows | Your gate's ability |
|---|---|---|
| `Gate::view_health` | Opening the page and seeing the dashboard's card | `viewHealth` |
| `Gate::run_health_checks` | **Run checks** | `runHealthChecks` |

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "Run checks": "Ejecutar comprobaciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

The names and results of laravel-health's own checks are translated too, such as **Disk space used** for `UsedDiskSpaceCheck`. The checks of Ping, Meilisearch and Reverb, and a check of your own, show their messages as they are written.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/health |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
