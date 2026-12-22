# halogen-backup

The application's backups on a page of a [Halogen](https://github.com/halogenhq/halogen) panel, over Spatie's [laravel-backup](https://spatie.be/docs/laravel-backup-rust). Each monitored destination has a card that says what is wrong with it, and one list has the archives of all of them. **Back up now** makes a backup on the queue, and the page follows it to its end. The [repository's README](https://github.com/halogenhq/halogen-backup#readme) says what the page does and who may see it.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-backup --features database-postgres
```

Enable the feature of your database's driver, and `s3` for a disk on S3. Install the driver's dump tool too, such as `pg_dump`, on the machine that runs the queue.

Say who sees the backups, who makes them and deletes an archive, and who downloads one:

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

Then add the plugin to the panel, in `src/admin/mod.rs`. **Back up now** runs on the queue and tells who pressed it how it went in a database notification, so the panel keeps [database notifications](https://halogenhq.dev/rust/docs/0.x/panels/notifications#database):

```rust
use halogen_backup::Backup;

Panel::new(AdminPolicy::view_panel)
    .database_notifications::<DatabaseNotification>()
    .plugin_with(Backup::default().navigation_group("Administration"))
```

The panel brings laravel-backup's service provider, with its commands and its settings, so your application lists no provider of it.

## Settings

| Setter | What it does |
|---|---|
| `navigation_group("Administration")` | Files the page in your sidebar group |
| `cluster::<C>()` | Files it in your cluster instead |

Name the backup, its disks and what it monitors in `with_config`. The page shows the monitored destinations, so monitor each disk that you back up to:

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

laravel-backup's [documentation](https://spatie.be/docs/laravel-backup-rust) has the other settings. Set `BACKUP_ARCHIVE_PASSWORD` to encrypt the archives.

**Back up now** runs on the `backups` queue, where a long backup holds up no other job, so run a worker for it beside your others: `laravel queue:work --queue=backups`. The panel and the workers have to share the default cache store, such as `database` or `redis`, which keeps the reading of the disks and the locks.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/rust/docs/0.x/localization), which come before the plugin's:

```json
{
    "Back up now": "Hacer una copia ahora"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## Schedule the backups

```rust
.with_schedule(|schedule, _| {
    schedule.command("backup:clean --isolated").daily_at("01:00");
    schedule.command("backup:run --isolated").daily_at("01:30");
    schedule.command("backup:monitor").daily_at("09:00");
})
```

With `--isolated` a scheduled backup and **Back up now** never run at once. `backup:clean` deletes the old archives, so schedule it wherever people press the button.

## Compatibility

| halogen | halogen-backup |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Development

The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/backup cargo test
```

A download test serves a sparse archive of a tebibyte, and passes because the download streams it.

## License

Licensed under the [MIT license](LICENSE).
