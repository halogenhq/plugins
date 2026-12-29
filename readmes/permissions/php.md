# Halogen Permissions for Laravel PHP

Give roles to the users of your [Halogen](https://halogenhq.dev) panel and choose what each role may do, with Spatie's [laravel-permission](https://spatie.be/docs/laravel-permission).

## Install

You need Halogen at the same version.

```shell
composer require halogen/permissions
php artisan vendor:publish --provider="Spatie\Permission\PermissionServiceProvider"
```

If your panel has tenants, set [two options](#panels-and-tenants) first. Then create the tables:

```shell
php artisan migrate
```

Add Spatie's trait to your user model:

```php
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    use HasRoles;
}
```

Add the plugin to the panel, in its provider:

```php
use Halogen\Permissions\Permissions;

return Panel::make('admin')
    ->plugins([Permissions::make()->navigationGroup('Staff')]);
```

## Give the first super admin a role

With the plugin on, a user can do only what one of their roles allows. Nobody has a role at first, so give your first admin the `super-admin` role from a seeder:

```php
use Spatie\Permission\Models\Role;

$admin->assignRole(Role::findOrCreate('super-admin', 'web'));
```

`web` is the panel's guard. If your panel names another with `guard()`, use that one.

A super admin holds every ability in the panel, but your policies still apply: if a policy refuses to delete a published post, a super admin can't delete it either.

- Only a super admin can give the role to someone or edit it.
- Nobody can rename or delete it, and the last user who has it keeps it.
- `superAdmin('owner')` uses another name for it.

Outside the panel, `$user->can()` doesn't know the role.

## Choose what a role may do

The Roles page is at `/admin/roles`. A role has a name and a list of the abilities that your panel checks, grouped by resource and page. Under **Posts**, `PostPolicy::update` shows as **Edit**, with its full name below. Under any other heading it shows as **Edit posts**. **Select all** beside a heading checks everything under it. An ability of your gate has a name such as `Gate::open_admin`.

A role never overrides a policy:

| The user's roles | What happens |
|---|---|
| Don't hold the ability | The user is refused |
| Hold the ability | Your policy decides, with its own rules on the record's owner or state |

- You can check only the abilities that you hold yourself. The others stay as they are when you save.
- A change applies from the user's next request.
- An ability that the panel doesn't check anymore shows under **No longer checked** in each role that has it. Uncheck it there.
- A permission that `givePermissionTo()` gave directly to a user counts too, but no page shows it.

In your own code, check permissions and not the names of roles, since an editor can rename a role.

## Give users roles

The resource of your panel's user model gets:

- **Roles**, an action on each row and on a selection, for users who pass the `update` of your users policy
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

Don't name a policy of your own `RolePolicy`. One ability would answer for both.

## Panels and tenants

Panels that sign in with the same guard share their roles.

In a panel with tenants, each tenant has its own roles, through Spatie's teams. Set both options in `config/permission.php` before you migrate:

```php
'teams' => true,
'team_resolver' => \Halogen\Permissions\TenantTeamResolver::class,
```

- A role that you create on the Roles page belongs to the current tenant.
- A user has a role only in the tenants where it was given.
- A role without a team, such as the super-admin role, shows in every tenant as **Whole application**, and only a super admin can change it.
- Outside a tenant, your policies decide alone. This covers the panel's access and the page that registers a tenant.

Name the tenant to give a role outside a request, such as in a seeder:

```php
$superAdmin = Role::findOrCreate('super-admin', 'web');

setPermissionsTeamId($store);
$admin->assignRole($superAdmin);
```

The panel doesn't start when it has tenants and teams are off, or when teams are on and it has no tenants.

## Options

| Setter | What it does |
|---|---|
| `superAdmin('owner')` | Names the role that holds every ability, `super-admin` by default |
| `navigationGroup('Staff')` | Places the Roles page in your sidebar |
| `cluster(BackOfficeCluster::class)` | Puts it in your cluster instead |

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "Whole application": "Toda la aplicación"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- Wildcard permissions aren't supported. The panel doesn't start with them on.
- A super admin of one tenant also manages the **Whole application** roles, which apply to every tenant. Give the super-admin role only to your own staff.
- Keep at least one super admin's account: refuse its deletion in your users policy.
- If your code writes to Spatie's tables without its models, run `php artisan permission:cache-reset`. The panel reads the tables, but `$user->can()` reads the cache.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/permissions |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
