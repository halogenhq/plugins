# halogen-operations

What an application does outside its requests, in a [Halogen](https://github.com/halogenhq/halogen) panel: how much waits on its queues, the jobs that failed for good, the batches, the runs of the workflows and the scheduled tasks. The [repository's README](../README.md) says what each page shows, what it keeps out and where Rust and Go differ.

## Installation

The module requires Halogen 0.6 on Laravel 0.5:

```shell
go get github.com/halogenhq/halogen-operations/go
```

Say who sees the queued work and who changes it. The queue serves every tenant, so answer for your own staff:

```go
func (u User) CanViewOperations() bool   { return u.IsStaff() }
func (u User) CanManageOperations() bool { return u.IsAdmin() }
```

Managing it forgets a failed job, cancels a batch or a run, and retries a job, a batch's failed jobs or a run, which does its work again. A hook of `Panel.AuthorizeFunc` answers these checks first, by [their names](../README.md#who-sees-it), such as `OperationsPolicy::view_any`, which a role grants.

Then add the plugin to the panel, in `admin/panel.go`:

```go
import operations "github.com/halogenhq/halogen-operations/go"

halogen.NewPanel("admin", viewPanel).
	Plugins(operations.New[models.User]())
```

The pages read the tables that your application has: the failed jobs and the batches where `config.Queue` keeps them, and the runs in the workflows' store.

## Settings

| Setter | What it does |
|---|---|
| `NavigationGroup("Administration")` | Files the pages in your sidebar group, in place of Operations |
| `Cluster(cluster)` | Files them in your cluster |
| `Queues(operations.Queue{Connection: "redis", Name: "mail"})` | Counts the jobs of these queues too, beside the default connection's own |
| `ScheduleMonitor(configure)` | Adds the Schedule page |

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/go/docs/0.x/localization), which come before the plugin's:

```json
{
    "Failed jobs": "Trabajos fallidos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## The Schedule page

`ScheduleMonitor()` installs [laravel-schedule-monitor-go](https://github.com/spatie/laravel-schedule-monitor-go), with its commands and its tables, so your application doesn't list the package. It follows every named task of your `Options.Schedule`, Halogen's own among them. Run `laravel migrate`, and `schedule-monitor:sync` after each deploy: until then, a task is "Not synced" and the sidebar counts it.

## Compatibility

| halogen | halogen-operations |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on the version that `go.mod` requires.

## Development

The tests run on SQLite in memory, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/operations go test ./...
DATABASE_URL=mysql://root@127.0.0.1/operations go test ./...
DATABASE_URL=mariadb://root@127.0.0.1/operations go test ./...
```

## License

Licensed under the [MIT license](../LICENSE).
