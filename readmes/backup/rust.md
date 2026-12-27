# Halogen Backup for Laravel Rust

See your application's backups in your [Halogen](https://halogenhq.dev) panel, download them and make one, with Spatie's [laravel-backup](https://spatie.be/docs/laravel-backup-rust).

## Install

You need Halogen at the same version.

```shell
cargo add halogen-backup --features database-postgres
```

Use the feature of your own database: `database-postgres`, `database-mysql` or `database-sqlite`. Add `s3` if you back up to S3. Install your database's dump tool, such as `pg_dump`, on the machine that runs the queue.

Say who may see the backups, who may make and delete them, and who may download one:

```rust
impl halogen_backup::BackupUser for User {
    fn can_view_backups(&self) -> bool {
        self.is_admin()
    }

    fn can_manage_backups(&self) -> bool {
        self.is_admin()
    }

    fn can_download_backups(&self) -> bool {
        self.is_owner()
    }
}
```

A backup holds the data of every tenant, so allow only the people who run the application.

Add the plugin to the panel, in `src/admin/mod.rs`. It needs [database notifications](https://halogenhq.dev/rust/docs/0.x/panels/notifications#database), to tell a user how their backup went:

```rust
use halogen_backup::Backup;

Panel::new(AdminPolicy::view_panel)
    .database_notifications::<DatabaseNotification>()
    .plugin_with(Backup::default().navigation_group("Administration"))
```

The plugin registers laravel-backup, so don't add its provider yourself.

## Choose what to back up

Set the backup's name and its disks in `with_config`. The page shows only the disks that you monitor, so list each disk in both places:

```rust
use halogen_backup::spatie_backup::Config;

.with_config(|config, _| {
    let backup = config.section_mut::<Config>();
    backup.backup.name = "shop".into();
    backup.backup.destination.disks = vec!["backups".into()];
    backup.monitor_backups[0].name = "shop".into();
    backup.monitor_backups[0].disks = vec!["backups".into()];
    backup.notifications.mail.to = vec!["ops@example.com".into()];
})
```

Set `BACKUP_ARCHIVE_PASSWORD` to encrypt the archives. [Spatie's documentation](https://spatie.be/docs/laravel-backup-rust) has the other settings.

## Run the queue

**Back up now** runs on the `backups` queue, for up to six hours. Give it a worker of its own, so a long backup doesn't hold up your other jobs:

```shell
laravel queue:work --queue=backups
```

The panel and the workers must share the default cache store, such as `database` or `redis`.

## Schedule the backups

```rust
.with_schedule(|schedule, _| {
    schedule.command("backup:clean --isolated").daily_at("01:00");
    schedule.command("backup:run --isolated").daily_at("01:30");
    schedule.command("backup:monitor").daily_at("09:00");
})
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
| `navigation_group("Administration")` | Puts the page in this sidebar group |
| `cluster::<C>()` | Puts it in your cluster instead |

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel::authorize_with`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `BackupPolicy::view_any` | Opening the page | `can_view_backups` |
| `BackupPolicy::view` | Seeing an archive in the list | `can_view_backups` |
| `BackupPolicy::delete` | **Delete** | `can_manage_backups` |
| `BackUpNow::authorize` | **Back up now** | `can_manage_backups` |
| `DownloadArchive::authorize` | **Download** | `can_download_backups` |

`BackupPolicy::create` and `BackupPolicy::update` are in the list too, but nothing uses them.

If your panel has an [activity log](https://halogenhq.dev/rust/docs/0.x/resources/activity-log), it records who made, downloaded and deleted a backup.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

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

[MIT](LICENSE)
