# Halogen Backup for Laravel Go

See your application's backups in your [Halogen](https://halogenhq.dev) panel, download them and make one, with Spatie's [laravel-backup](https://spatie.be/docs/laravel-backup-go).

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-backup/go
```

Install your database's dump tool, such as `pg_dump`, on the machine that runs the queue.

Say who may see the backups, who may make and delete them, and who may download one:

```go
func (u User) CanViewBackups() bool     { return u.IsAdmin() }
func (u User) CanManageBackups() bool   { return u.IsAdmin() }
func (u User) CanDownloadBackups() bool { return u.IsOwner() }
```

A backup holds the data of every tenant, so allow only the people who run the application.

Add the plugin to the panel, in `admin/panel.go`, with the backup's name and its disks. The page shows only the disks that you monitor, so list each disk in both places:

```go
import (
	backup "github.com/halogenhq/halogen-backup/go"
	spatie "github.com/spatie/laravel-backup-go"
)

halogen.NewPanel("admin", viewPanel).
	DatabaseNotifications(databasenotifications.New("notifications")).
	Plugins(backup.New[models.User](func(cfg *spatie.Config) {
		cfg.Name = "shop"
		cfg.Disks = []string{"backups"}
		cfg.Monitors = []spatie.Monitor{{
			Name:   "shop",
			Disks:  []string{"backups"},
			Checks: []spatie.HealthCheck{spatie.MaximumAge(24 * time.Hour)},
		}}
		cfg.Notifications.MailTo = "ops@example.com"
	}).NavigationGroup("Administration"))
```

- The plugin needs [database notifications](https://halogenhq.dev/go/docs/0.x/panels/notifications#database), to tell a user how their backup went.
- It installs laravel-backup, so don't list that package yourself.
- Set `BACKUP_ARCHIVE_PASSWORD` to encrypt the archives.
- [Spatie's documentation](https://spatie.be/docs/laravel-backup-go) has the other settings.

## Run the queue

**Back up now** runs on the `backups` queue, for up to six hours. Give it a worker of its own, so a long backup doesn't hold up your other jobs:

```shell
laravel queue:work --queue=backups
```

The panel and the workers must share the default cache store, such as `database` or `redis`.

## Schedule the backups

```go
func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Command("backup:clean --isolated").DailyAt("01:00")
	s.Command("backup:run --isolated").DailyAt("01:30")
	s.Command("backup:monitor").DailyAt("09:00")
}
```

With `--isolated`, a scheduled backup and **Back up now** never run at the same time. `backup:clean` deletes the old archives, so schedule it even if you make backups only from the page.

## The Backups page

- **A card for each destination** says if it's healthy, how old its newest archive is and how much space the archives take. If a check failed, the destination can't be reached or the last run failed, the card says so. The error itself is in your application's log.
- **The list** has the archives of every destination, newest first. You can search by name, backup or disk.
- **Back up now** makes a full backup, one at a time and at most five an hour for each user. The page follows it, and a notification tells the user how it went.
- **Download** asks for the user's password first.
- **Delete** removes an archive. The newest archive of a destination can't be deleted.

The sidebar shows the number of unhealthy destinations. The page reads the disks at most once a minute.

## Options

| Setter | What it does |
|---|---|
| `NavigationGroup("Administration")` | Puts the page in this sidebar group |
| `Cluster(cluster)` | Puts it in your cluster instead |

If you make a disk with `cfg.ResolveDisk`, it needs the `ReadStream` method of Laravel's `*storage.Disk` for downloads to work.

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel.AuthorizeFunc`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `BackupPolicy::view_any` | Opening the page | `CanViewBackups` |
| `BackupPolicy::view` | Seeing an archive in the list | `CanViewBackups` |
| `BackupPolicy::delete` | **Delete** | `CanManageBackups` |
| `BackUpNow::authorize` | **Back up now** | `CanManageBackups` |
| `DownloadArchive::authorize` | **Download** | `CanDownloadBackups` |

`BackupPolicy::create` and `BackupPolicy::update` are in the list too, but nothing uses them.

If your panel has an [activity log](https://halogenhq.dev/go/docs/0.x/resources/activity-log), it records who made, downloaded and deleted a backup.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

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

| halogen | halogen-backup |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
