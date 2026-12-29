# Halogen Permissions for Laravel Rust

Give roles to the users of your [Halogen](https://halogenhq.dev) panel and choose what each role may do, with Spatie's [laravel-permission](https://spatie.be/docs/laravel-permission-rust).

## Install

You need Halogen at the same version. Your panel's user is a model with an integer key and a morph alias.

```shell
cargo add halogen-permissions
```

Add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_permissions::Permissions;

Panel::new(AdminPolicy::view_panel).plugin_with(Permissions::new().navigation_group("Staff"))
```

Create the tables:

```shell
laravel migrate
```

The plugin registers laravel-permission with its commands and its tables, so don't add its provider yourself.

## Give the first super admin a role

With the plugin on, a user can do only what one of their roles allows. Nobody has a role at first, so give your first admin the `super-admin` role before you sign in:

```shell
laravel permission:create-role super-admin admin
laravel permission:assign-role super-admin 1 admin
```

`1` is the user's ID and `admin` is the panel's ID. To do the same in a seeder:

```rust
use halogen_permissions::spatie_permission::{PermissionRegistrar, Subject};

let registrar = laravel::resolve::<PermissionRegistrar>().await?;
let super_admin = registrar.find_or_create_role("super-admin", "admin", None).await?;
registrar
    .user(Subject::for_model(&admin, "admin"))?
    .assign_role(super_admin.identifier())
    .await?;
```

A super admin holds every ability, but your policies still apply: if a policy refuses to delete a published post, a super admin can't delete it either.

- Only a super admin can give the role to someone or edit it.
- Nobody can rename or delete it, and the last user who has it keeps it.
- `Permissions::super_admin("Editor-in-chief")` uses another name for it.

## Choose what a role may do

The Roles page is at `/admin/roles`. A role has a name and a list of the abilities that your panel checks, grouped by resource and page. Under **Posts**, `PostPolicy::update` shows as **Edit**, with its full name below. Under any other heading it shows as **Edit posts**. **Select all** beside a heading checks everything under it.

A role never overrides a policy:

| The user's roles | What happens |
|---|---|
| Don't hold the ability | The user is refused |
| Hold the ability | Your policy decides, with its own rules on the record's owner or state |

- You can check only the abilities that you hold yourself. The others stay as they are when you save.
- A change applies from the user's next request.
- If you rename a resource, its old abilities show under **No longer checked** in each role that has them. Uncheck them there.

The checks of a resource's policy have names already. Name a check that you pass yourself with `halogen::ability!`. A function or a closure without it has no name, so roles don't affect it. See [the abilities that the panel checks](https://halogenhq.dev/rust/docs/0.x/users/authorization#list-the-abilities-that-the-panel-checks).

The panel's own access is an ability too when you name it, as in `Panel::new(ability!(AdminPolicy::view_panel))`. In a panel without tenants, each user then needs a role with that ability to get in.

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

Each panel has its own roles, even when two panels share a user model.

In a panel with tenants, each tenant has its own roles too. Set `PERMISSION_TEAMS=true` and add the plugin with `Permissions::teams()`. The tenant needs an integer key.

```rust
Panel::new(PortalPolicy::view_portal)
    .tenant::<Publication>()
    .plugin_with(Permissions::teams())
```

- A role that you create on the Roles page belongs to the current tenant.
- A user has a role only in the tenants where it was given.
- The super-admin role belongs to no tenant. It shows in every tenant as **Whole application**, and only a super admin can change it.
- Outside a tenant, your policies decide alone. This covers the panel's access and the page that registers a tenant.

Pass the tenant's key to give a role from the command line:

```shell
laravel permission:create-role super-admin portal
laravel permission:assign-role super-admin 1 portal --team-id 3
```

The panel doesn't start when it has tenants and teams are off, or when teams are on and it has no tenants.

## Options

- `navigation_group("Staff")` places the Roles page in your sidebar.
- `cluster::<C>()` puts it in your cluster instead.
- laravel-permission reads its own settings from the environment, such as `PERMISSION_EVENTS` and `PERMISSION_CACHE_STORE`. [Its documentation](https://spatie.be/docs/laravel-permission-rust) lists them.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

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

[MIT](LICENSE)
