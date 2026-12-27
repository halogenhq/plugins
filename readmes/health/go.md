# Halogen Health for Laravel Go

See the health checks of your application in your [Halogen](https://halogenhq.dev) panel and run them again, with Spatie's [laravel-health](https://spatie.be/docs/laravel-health-go).

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-health/go
```

Say who may see the results and who may run the checks:

```go
func (u User) CanViewHealth() bool      { return u.IsAdmin() }
func (u User) CanRunHealthChecks() bool { return u.IsAdmin() }
```

The checks are about the whole application, and a result can show an error of your services. Allow only your own staff, not the admins of a tenant.

Add the plugin to the panel with your checks, in `admin/panel.go`:

```go
import (
	health "github.com/halogenhq/halogen-health/go"
	checks "github.com/spatie/laravel-health-go"
)

halogen.NewPanel("admin", viewPanel).
	Plugins(health.New[models.User](func(config *checks.Config) {
		config.Checks = []checks.Registration{
			checks.Register("DebugMode", checks.DebugModeCheck{}),
			checks.Register("UsedDiskSpace", checks.UsedDiskSpaceCheck{WarnAbove: 70, FailAbove: 90}),
		}
	}).NavigationGroup("Administration"))
```

[Spatie's documentation](https://spatie.be/docs/laravel-health-go) lists all the checks.

Run `laravel migrate`, which creates the `health_check_result_history_items` table. The plugin installs laravel-health, so don't list that package yourself.

## Schedule the checks

The page shows what the last run found, so run the checks every minute. The first two commands are the heartbeats that the queue check and the schedule check need:

```go
func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Command("health:queue-check-dispatch-jobs").EveryMinute()
	s.Command("health:schedule-check-heartbeat").EveryMinute()
	s.Command("health:check").EveryMinute()
}
```

## The Health page

- Each check has a card with its last result.
- A table lists the runs of the last five days.
- **Run checks** runs every check and sends the same notifications as a scheduled run. Each user can do it five times a minute. While the checks are paused, it runs nothing and says so.

The sidebar and a card on the panel's home dashboard show how many checks need attention.

## Options

- `NavigationGroup("Administration")` puts the page in this sidebar group.
- `Cluster(cluster)` puts it in your cluster instead.
- `WithoutPanelWidgets("health-summary")` on your home dashboard removes the card.
- laravel-health reads its own settings from the environment, such as `HEALTH_NOTIFICATIONS_ENABLED`.

If you set `config.Stores` yourself, include `checks.DatabaseStore("")`. Without it, the table of runs is empty. The cards show the results of your first store.

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel.AuthorizeFunc`, these are the plugin's:

| Ability | Allows | Without roles |
|---|---|---|
| `HealthPolicy::view` | Opening the page and seeing the dashboard's card | `CanViewHealth` |
| `RunHealthChecks::authorize` | **Run checks** | `CanRunHealthChecks` |

Don't use `HealthPolicy` as the owner of an ability of your own. If you have a resource over a model named `Health`, give its policy another `Owner`. One ability would answer for both.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

```json
{
    "Run checks": "Ejecutar comprobaciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

The names and results of laravel-health's own checks are translated too, such as **Disk space used** for `UsedDiskSpace`. Register it under the name that [Spatie's README](https://github.com/spatie/laravel-health-go) uses, as in the sample above. A check of your own shows its label and its message as you write them.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-health |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
