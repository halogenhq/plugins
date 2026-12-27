# Halogen Backup for Laravel PHP

See and make your application's backups in a [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-backup](https://spatie.be/docs/laravel-backup).

## Install

You need Halogen at the same version.

```shell
composer require halogen/backup
php artisan vendor:publish --provider="Spatie\Backup\BackupServiceProvider" --tag=backup-config
```

Say who may see the backups, who may make and delete them, and who may download one, in a service provider:

```php
use Illuminate\Support\Facades\Gate;

public function boot(): void
{
    Gate::define('viewBackups', fn (User $user): bool => $user->isAdmin());
    Gate::define('manageBackups', fn (User $user): bool => $user->isAdmin());
    Gate::define('downloadBackups', fn (User $user): bool => $user->isOwner());
}
```

Nobody sees the page until you define them. An archive holds the whole database, with every tenant's data.

Add the plugin to the panel, in its provider:

```php
use Halogen\Backup\Backup;

return Panel::make('admin')
    ->databaseNotifications()
    ->plugins([Backup::make()->navigationGroup('Administration')]);
```

The [database notifications](https://halogenhq.dev/php/docs/0.x/panels/notifications) tell a user how their backup went.

## Choose what to back up

Set `config/backup.php` as [Spatie's documentation](https://spatie.be/docs/laravel-backup) shows. The page shows the destinations in `monitor_backups`, so list each disk that you back up to there. The published file has a second application as an example. Remove it.

Install your database's dump tool, such as `pg_dump`, on the machine that runs the queue.

## Run the queue

**Back up now** runs on the `backups` queue. Run a worker for it beside your others:

```shell
php artisan queue:work --queue=backups
```

A backup may take six hours. In `config/queue.php`, set the connection's `retry_after` higher than that, or lower the limit with `timeout()`, in seconds:

```php
Backup::make()->timeout(1800)
```

`retry_after` must be higher than the timeout. If it isn't, the queue starts the same backup twice, so the panel doesn't start with `APP_DEBUG` on, and `halogen:doctor` warns.

The panel and the workers must share the default cache store, such as `database` or `redis`.

## Schedule the backups

```php
use Illuminate\Support\Facades\Schedule;

Schedule::command('backup:clean')->daily()->at('01:00');
Schedule::command('backup:run --isolated')->daily()->at('01:30');
Schedule::command('backup:monitor')->daily()->at('09:00');
```

`--isolated` keeps a scheduled backup from running at the same time as **Back up now**, for up to an hour. `backup:clean` deletes the old archives.

## The Backups page

- **A card for each destination** says if it's healthy, how old its newest archive is and how much space the archives take. If a check failed, the destination can't be reached or the last run failed, the card says so. The error itself is in your application's log.
- **The list** has the archives of every destination, newest first. You can search by archive or disk.
- **Back up now** makes a full backup, one at a time and at most five an hour for each user. The page follows it, and a notification tells the user how it went.
- **Download** asks for the user's password first.
- **Delete** removes an archive. The newest archive of a destination can't be deleted.

The sidebar shows the number of unhealthy destinations. The page reads the disks at most once a minute.

## Options

| Setter | What it does |
|---|---|
| `navigationGroup('Administration')` | Puts the page in this sidebar group |
| `cluster(BackOfficeCluster::class)` | Puts it in your cluster instead |
| `timeout(1800)` | Stops a **Back up now** that takes longer, in seconds |

## Roles

If you give abilities to roles with [Halogen Permissions](https://halogenhq.dev/plugins/permissions), these are the plugin's. The gate still has to allow the user too.

| Ability | Allows | Your gate's ability |
|---|---|---|
| `BackupPolicy::view_any` | Opening the page | `viewBackups` |
| `BackupPolicy::view` | Seeing an archive in the list | `viewBackups` |
| `BackupPolicy::delete` | **Delete** | `manageBackups` |
| `BackupPolicy::back_up` | **Back up now** | `manageBackups` |
| `BackupPolicy::download` | **Download** | `downloadBackups` |

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "Back up now": "Hacer una copia ahora"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- **Back up now** always backs up everything. A partial backup would hide that a full one is missing.
- You can't restore a backup from the panel.
- The panel has no button for `backup:clean`. Use the schedule.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/backup |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
