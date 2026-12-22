# halogen-permissions

Roles and permissions in a [Halogen](https://github.com/halogenhq/halogen) panel, over Spatie's [laravel-permission for Go](https://github.com/spatie/laravel-permission-go). A roles page grants the abilities that the panel checks, by their names, and **Roles** on your users resource gives users roles. The [repository's README](../README.md) says what the plugin does and leaves out.

## Installation

The module requires Halogen 0.6 on Laravel 0.5:

```shell
go get github.com/halogenhq/halogen-permissions/go
```

Add the plugin to the panel, in `admin/panel.go`:

```go
import permissions "github.com/halogenhq/halogen-permissions/go"

halogen.NewPanel("admin", policies.ViewPanel).
	Plugins(permissions.New[models.User]().NavigationGroup("Staff"))
```

The plugin installs laravel-permission with its commands and its tables, so your application doesn't list `permission.New()` in its packages. Run `laravel migrate` to create the tables. They keep the port's table and column names. The index of each model's assignments has a name of its own, as the PHP package's migration gives it, since MySQL and MariaDB refuse the 66 characters of the name that the port's migration builds from the columns.

## Give the first super admin a role

What no role holds is denied, so the panel lets nobody through anything that it names until a user holds a role. Create the super-admin role in the panel's guard, which is the panel's ID, `admin` here, and give it to your first admin from a seeder, with Spatie's registrar:

```go
import permission "github.com/spatie/laravel-permission-go"

registrar := permission.From(ctx)
superAdmin, err := registrar.CreateGlobalRole(ctx, "super-admin", "admin")
if err != nil {
	return err
}
held, err := registrar.For(&admin, "admin")
if err != nil {
	return err
}
return held.AssignRole(ctx, permission.FromModel(superAdmin))
```

A super admin holds every ability, and the policy still decides, so a policy's owner and state rules hold for a super admin as for everyone, such as a refusal to delete a published post. `SuperAdmin("Editor-in-chief")` names another role. Only a super admin gives it or edits it, nobody renames or deletes it, and its last holder keeps it. The role is the application's: a role of that name that a tenant owns holds nothing more.

## Grant abilities to roles

The roles page, at `/admin/roles`, lists the panel's roles with how many abilities each grants and how many users hold it. A role's form has its name and its abilities, which `Panel.Abilities` lists: the panel's own, then each resource's, then each page's, under their labels. The usual methods read in words, such as **Edit** for `PostPolicy::update`, an action's `authorize` reads as the action, such as **Publish post** for `PublishPost::authorize`, and every option shows its full name below it. A name that several parts of the panel check shows once, under the first.

- A note beside **Abilities** says that they are what the policies may allow the role's holders, not what they will.
- An ability that the editor's roles don't hold shows, and can't be checked.
- A save writes what changed, and keeps the grants that the editor doesn't hold.
- A name that the role stores and the panel doesn't check, such as one of a renamed resource, shows under **No longer checked**, where an editor who holds it unchecks it.

The hook answers each named check before its ability: it denies an ability that none of the user's roles holds, and leaves every other to the ability, so a granted `update` still meets its owner and state rules. A function that you pass without `ability.New`, or a policy function as it is, has no name, so no role grants it and the hook leaves it alone. The [authorization guide](https://halogenhq.dev/go/docs/0.x/users/authorization#list-the-abilities-that-the-panel-checks) says how to name one. The panel's own access is one of them when `NewPanel` takes a named ability, and in a panel without tenants a user then enters the panel only through a role that holds it.

## Give users roles

**Roles** shows on each row of the resource whose model is the panel's user type, and as a bulk action. Its modal gives roles and takes others, among the roles of the panel, and needs the users policy's `Update`. The editor gives and takes only the roles whose abilities they all hold, and only a super admin gives or takes the super-admin role. The list gets a **Roles** column and a **Roles** filter. Each run records who gave whom which role in the activity log.

## Who manages roles

The roles page's policy is `RolePolicy`, whose abilities a role grants like any other:

| Ability | Lets a user |
|---|---|
| `RolePolicy::view_any` | Open the roles page |
| `RolePolicy::view` | View a role |
| `RolePolicy::create` | Create a role |
| `RolePolicy::update` | Edit a role, except the super-admin role and, under a tenant, the application's roles, which are a super admin's |
| `RolePolicy::delete` | Delete a role whose abilities the user holds each, except the super-admin role, which nobody deletes, and, under a tenant, the application's roles |

The Rust crate names them the same. Give a policy of your own another `Owner` than `RolePolicy`, since one grant would answer both.

## Panels and tenants

Each panel keeps its roles under a guard named for its ID, so two panels of one user type keep their roles apart.

A panel with tenants keeps each tenant's roles through Spatie's teams, whose team is the tenant's key. Set `PERMISSION_TEAMS=true`:

```go
halogen.NewPanel("portal", policies.ViewPortal).
	Tenant[models.Publication]().
	Plugins(permissions.New[models.User]())
```

A role that the roles page creates belongs to the request's tenant. A role without a team, such as the super-admin role, is the application's: it shows on every tenant's page, marked **Whole application**, and only a super admin changes it. **Roles** gives a role under the request's tenant, so a user holds it in each tenant where it was given.

The team that `permission.WithTeam` sets wins over the request's tenant, inside a request and outside one, since it is your application's own choice: a seeder that gives a tenant's roles, or a hook that gives a role in another tenant than the request's, such as a new tenant's or every tenant of a member who changed:

```go
writer, err := registrar.FindRole(permission.WithTeam(ctx, "3"), permission.Name("writer"), "portal")
if err != nil {
	return err
}
held, err := registrar.For(&member, "portal")
if err != nil {
	return err
}
return held.AssignRole(permission.WithTeam(ctx, "3"), permission.FromModel(writer))
```

Without one, the team is the request's tenant, and outside a tenant the application's.

Every role is given under a tenant, so a check outside one is its policy's alone: the panel's access rule, which runs before the tenant is known, and the pages outside a tenant, such as the one that registers a tenant.

Spatie's port keeps an empty team as the application's, so a panel without tenants works with teams on too, and one application may run a staff panel and a tenant portal side by side. The boot fails on a panel with tenants and teams off, and when Spatie's wildcards are on.

## Configuration

laravel-permission reads its settings from the environment, such as `PERMISSION_TEAMS` and `PERMISSION_EVENTS`, and its [documentation](https://spatie.be/docs/laravel-permission-go/v1/introduction) lists them. Leave `PERMISSION_WILDCARD` unset.

`Cluster(cluster)` files the roles page in a cluster instead of a sidebar group.

Spatie's port keeps a user's key as text. On PostgreSQL, the **Roles** filter compares it with an integer key by casting it, and with a text key as it is.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/go/docs/0.x/localization), which come before the plugin's:

```json
{
    "Whole application": "Toda la aplicación"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## Compatibility

| halogen | halogen-permissions |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

`go list -m halogenhq.dev/halogen` prints the version that a release was built and tested on. The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check, which signs in `CheckUser`.

## Development

The tests run on SQLite in memory, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/permissions go test ./...
DATABASE_URL=mysql://root@127.0.0.1/permissions go test ./...
DATABASE_URL=mariadb://root@127.0.0.1/permissions go test ./...
```

The `release` workflow tags the module `go/vX.Y.Z` on the commit of the plugin's tag, and the Go module proxy fetches it from there.

## License

Licensed under the [MIT license](../LICENSE).
