# Halogen Permissions for Laravel Go

Give roles to the users of your [Halogen](https://halogenhq.dev) panel and choose what each role may do, with Spatie's [laravel-permission](https://github.com/spatie/laravel-permission-go).

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-permissions/go
```

Add the plugin to the panel, in `admin/panel.go`:

```go
import permissions "github.com/halogenhq/halogen-permissions/go"

halogen.NewPanel("admin", policies.ViewPanel).
	Plugins(permissions.New[models.User]().NavigationGroup("Staff"))
```

Create the tables:

```shell
laravel migrate
```

The plugin installs laravel-permission with its commands and its tables, so don't add `permission.New()` to your packages.

## Give the first super admin a role

With the plugin on, a user can do only what one of their roles allows. Nobody has a role at first, so give your first admin the `super-admin` role in a seeder. `admin` is the panel's ID:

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

A super admin holds every ability, but your policies still apply: if a policy refuses to delete a published post, a super admin can't delete it either.

- Only a super admin can give the role to someone or edit it.
- Nobody can rename or delete it, and the last user who has it keeps it.
- `SuperAdmin("Editor-in-chief")` uses another name for it.

## Choose what a role may do

The Roles page is at `/admin/roles`. A role has a name and a list of the abilities that your panel checks, grouped by resource and page. Under **Posts**, `PostPolicy::update` shows as **Edit**, with its full name below. Under any other heading it shows as **Edit posts**. **Select all** beside a heading checks everything under it.

A role never overrides a policy:

| The user's roles | What happens |
|---|---|
| Don't hold the ability | The user is refused |
| Hold the ability | Your policy decides, with its own rules on the record's owner or state |

- You can check only the abilities that you hold yourself. The others stay as they are when you save.
- A change applies from the user's next request.
- If you rename a resource, its old abilities show under **No longer checked** in each role that has them. Someone who holds one can uncheck it there.

Name a check with `ability.New`. A plain function has no name, so roles don't affect it. See [the abilities that the panel checks](https://halogenhq.dev/go/docs/0.x/users/authorization#list-the-abilities-that-the-panel-checks).

The panel's own access is an ability too when `NewPanel` takes a named one. In a panel without tenants, each user then needs a role with that ability to get in.

## Give users roles

The resource of your panel's user model gets:

- **Roles**, an action on each row and on a selection, for users who pass the `Update` of your users policy
- a **Roles** column and a **Roles** filter

You can give or take a role only if you hold each of its abilities. The activity log records who gave which role to whom.

## Let others manage roles

At first only a super admin can open the Roles page. To let others in, give their role these abilities:

| Ability | Lets a user |
|---|---|
| `RolePolicy::view_any` | Open the Roles page |
| `RolePolicy::view` | View a role |
| `RolePolicy::create` | Create a role |
| `RolePolicy::update` | Edit a role, except the super-admin role |
| `RolePolicy::delete` | Delete a role, except the super-admin role, if they hold each of its abilities |

Don't use `RolePolicy` as the `Owner` of a policy of your own. One ability would answer for both.

## Panels and tenants

Each panel has its own roles, even when two panels share a user model.

In a panel with tenants, each tenant has its own roles too. Set `PERMISSION_TEAMS=true`:

```go
halogen.NewPanel("portal", policies.ViewPortal).
	Tenant[models.Publication]().
	Plugins(permissions.New[models.User]())
```

- A role that you create on the Roles page belongs to the current tenant.
- A user has a role only in the tenants where it was given.
- The super-admin role belongs to no tenant. It shows in every tenant as **Whole application**, and only a super admin can change it.
- Outside a tenant, your policies decide alone. This covers the panel's access and the page that registers a tenant.

To give a role of another tenant, such as in a seeder, put the tenant's key in the context with `permission.WithTeam`:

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

The panel doesn't start when it has tenants and teams are off. A panel without tenants works with teams on or off, so one application can have both kinds.

## Options

- `NavigationGroup("Staff")` places the Roles page in your sidebar.
- `Cluster(cluster)` puts it in your cluster instead.
- laravel-permission reads its own settings from the environment, such as `PERMISSION_EVENTS`. [Its documentation](https://spatie.be/docs/laravel-permission-go/v1/introduction) lists them.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

```json
{
    "Whole application": "Toda la aplicación"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- Permissions that Spatie's package gives directly to a user aren't read or shown. Use a role.
- Wildcard permissions aren't supported. The panel doesn't start with `PERMISSION_WILDCARD` on.
- Super admins also manage the **Whole application** roles, which apply to every tenant. Give the super-admin role only to your own staff.
- Keep at least one super admin's account: refuse its deletion in your users policy.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-permissions |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
