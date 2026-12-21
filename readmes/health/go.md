# halogen-health

The application's health checks on a page of a [Halogen](https://github.com/halogenhq/halogen) panel, over Spatie's [laravel-health for Go](https://spatie.be/docs/laravel-health-go). Each check has a card with its last result, a table keeps the runs before it, and **Run checks** runs them again. The sidebar counts the checks that need attention, and so does a card on the home dashboard.

## Installation

The module requires Halogen 0.5 on Laravel 0.4:

```shell
go get github.com/halogenhq/halogen-health/go@v0.1.0
```

Say who sees the results, which name your services and may quote their errors, and who runs the checks:

```go
func (u User) CanViewHealth() bool      { return u.IsAdmin() }
func (u User) CanRunHealthChecks() bool { return u.IsAdmin() }
```

The checks are the whole application's, whatever the panel's tenant, so answer for your own staff, never for a tenant's admin.

Then add the plugin to the panel with your checks, in `admin/panel.go`:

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

The panel installs laravel-health, with its commands and its `health_check_result_history_items` table, so your application doesn't list the package. Run `laravel migrate` to create the table.

## Grant the checks to roles

The panel lists the plugin's checks among its abilities, under the names that a roles plugin keeps its grants by. Halogen for Laravel Rust gives them the same names.

| Ability | Decides | Asks |
|---|---|---|
| `HealthPolicy::view` | Who opens the Health page and sees the home dashboard's card | `CanViewHealth` |
| `RunHealthChecks::authorize` | Who runs **Run checks** | `CanRunHealthChecks` |

`Panel.Abilities` lists `HealthPolicy::view` twice, for the panel, whose home dashboard shows the card, and for the Health page, with `RunHealthChecks::authorize` under the page. The panel's `AuthorizeFunc` hooks answer each check before your user's methods do, so a role that holds `HealthPolicy::view` opens the page whatever `CanViewHealth` says.

The names are the plugin's, and `health.New` declares `HealthPolicy::view`. Give an ability of your own an owner other than `HealthPolicy`, and the policy of a resource over a `Health` model an `Owner`, since one grant would answer both.

## Schedule the checks

The page shows what the last run found. Schedule the runs in your application's `Options.Schedule`, with the heartbeats that the queue's and the schedule's checks read:

```go
func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Command("health:queue-check-dispatch-jobs").EveryMinute()
	s.Command("health:schedule-check-heartbeat").EveryMinute()
	s.Command("health:check").EveryMinute()
}
```

## Run the checks from the page

**Run checks** runs every check and keeps the run, as `health:check` does, and sends the same notifications. Each user runs it five times a minute at most, since each run calls every check, and a sixth run waits with a toast that says how long. A run while the checks are paused says so, and runs nothing. A run that fails, such as one whose store refuses its results, is reported to your application's error reporting, and its toast says that the checks didn't finish.

## Configuration

laravel-health reads its settings from the environment, such as `HEALTH_NOTIFICATIONS_ENABLED`, and its [documentation](https://spatie.be/docs/laravel-health-go) lists them with the checks.

The table of runs reads `health_check_result_history_items`, the table of the port's database store, which keeps five days. The port keeps its results in the cache by default, which holds no history, so the plugin makes the database store its first one, as the crate's is. An application that sets `config.Stores` has an empty table of runs unless its stores include `checks.DatabaseStore("")`, and its cards show what its first store holds.

`Cluster(cluster)` files the page in a cluster instead of a sidebar group. A home dashboard leaves the card out with `WithoutPanelWidgets("health-summary")`.

The plugin's texts are in its catalog, in English and Vietnamese: `lang/en.json` and `lang/vi.json`. The catalog names each check that laravel-health builds in, registered under the name that its README gives it, such as **Disk space used** for `UsedDiskSpace`, and words what it finds with the numbers that it measured, such as **The disk is almost full (82% used).**, in the request's locale. A check with a `Label` shows its label. A check with another name, and a check of your own, shows its label and what it finds in its own words. A panel in another locale shows them in English until you give it that locale's messages, key for key, in the panel:

```go
//go:embed lang/vendor/halogen-health/vi.json
var healthVi []byte

panel.CatalogTranslations(health.Catalog, "vi", healthVi)
```

## Compatibility

| github.com/halogenhq/halogen-health/go | halogenhq.dev/halogen |
|---|---|
| v0.1 | v0.5 |

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on the version that `go.mod` requires. The check signs in `CheckUser`, which sees the results and runs the checks.

## Development

The tests run on SQLite in memory, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/health go test ./...
DATABASE_URL=mysql://root@127.0.0.1/health go test ./...
DATABASE_URL=mariadb://root@127.0.0.1/health go test ./...
```

## License

Licensed under the [MIT license](../LICENSE).
