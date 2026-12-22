# halogen-permissions

Roles and permissions in a [Halogen](https://github.com/halogenhq/halogen) panel, over Spatie's [laravel-permission](https://spatie.be/docs/laravel-permission-rust). A roles page grants the abilities that the panel checks, by their names, and **Roles** on your users resource gives users roles. The [repository's README](../README.md) says what the plugin does and leaves out.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-permissions
```

Your panel's user is a model with an integer key, which Spatie's tables keep by its morph alias. Add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_permissions::Permissions;

Panel::new(AdminPolicy::view_panel).plugin_with(Permissions::new().navigation_group("Staff"))
```

The panel brings laravel-permission's service provider, with its commands and its tables, so your application lists no provider of it. Run `laravel migrate` to create the tables.

## Give the first super admin a role

What no role holds is denied, so the panel lets nobody through anything that it names until a user holds a role. Create the super-admin role in the panel's guard, which is the panel's ID, `admin` for `Panel::new`, and give it to your first admin with Spatie's commands:

```shell
laravel permission:create-role super-admin admin
laravel permission:assign-role super-admin 1 admin
```

Or from a seeder, with Spatie's registrar:

```rust
use halogen_permissions::spatie_permission::{PermissionRegistrar, Subject};

let registrar = laravel::resolve::<PermissionRegistrar>().await?;
let super_admin = registrar.find_or_create_role("super-admin", "admin", None).await?;
registrar
    .user(Subject::for_model(&admin, "admin"))?
    .assign_role(super_admin.identifier())
    .await?;
```

`Permissions::super_admin("Editor-in-chief")` names another role. Only a super admin gives it or edits it, nobody renames or deletes it, and its last holder keeps it.

## Grant abilities to roles

The roles page, at `/admin/roles`, lists the panel's roles with how many abilities each grants and how many users hold it. A role's form has its name and its abilities, which `Panel::abilities` lists: the panel's own, then each resource's, then each page's, under their labels. The usual methods read in words, such as **Edit** for `PostPolicy::update`, an action's `authorize` reads as the action, such as **Publish post**, and every option shows its full name below it.

- A note beside **Abilities** says that they are what the policies may allow the role's holders, not what they will.
- An ability that the editor's roles don't hold shows, and can't be checked.
- A save writes what changed, and keeps the grants that the editor doesn't hold.
- A name that the role stores and the panel doesn't check, such as one of a renamed resource, shows under **No longer checked**, where any editor of the role unchecks it.

The hook answers each named check before its policy: a super admin holds every ability, and the policy still decides, so a policy's state and owner rules hold for everyone. A user whose roles don't hold an ability is denied it, and the policy decides the rest. A check that you pass without `halogen::ability!`, or a closure, has no name, so no role grants it and the hook leaves it alone. The [authorization guide](https://halogenhq.dev/rust/docs/0.x/users/authorization#list-the-abilities-that-the-panel-checks) says how to name one. The panel's own access is one of them when `Panel::new` takes a named ability, and in a panel without tenants a user then enters the panel only through a role that holds it.

## Give users roles

**Roles** shows on each row of the resource whose model is the panel's user, and as a bulk action. Its modal gives roles and takes others, among the roles of the panel, and needs the users policy's `update`. The editor gives and takes only the roles whose abilities they all hold, and only a super admin gives or takes the super-admin role. The list gets a **Roles** column and a **Roles** filter. Each run records who gave whom which role in the activity log.

## Who manages roles

The roles page's policy is `RolePolicy`, whose abilities a role grants like any other:

| Ability | Lets a user |
|---|---|
| `RolePolicy::view_any` | Open the roles page |
| `RolePolicy::view` | View a role |
| `RolePolicy::create` | Create a role |
| `RolePolicy::update` | Edit a role, except the super-admin role and, under a tenant, the application's roles, which are a super admin's |
| `RolePolicy::delete` | Delete a role whose abilities the user holds each, except the super-admin role, which nobody deletes, and, under a tenant, the application's roles |

The Go module names them the same. Give a policy of your own another owner than `RolePolicy`, since one grant would answer both.

## Panels and tenants

Each panel keeps its roles under a guard named for its ID, so two panels of one user type keep their roles apart.

A panel with tenants keeps each tenant's roles through Spatie's teams. Set `PERMISSION_TEAMS=true` and add `Permissions::teams()`, whose roles are Spatie's `TeamRole`s:

```rust
Panel::new(PortalPolicy::view_portal)
    .tenant::<Publication>()
    .plugin_with(Permissions::teams())
```

A role that the roles page creates belongs to the request's tenant. A role without a team, such as the super-admin role, is the application's: it shows on every tenant's page, marked **Whole application**, and only a super admin changes it. **Roles** gives a role under the request's tenant, so a user holds it in each tenant where it was given. `permission:assign-role` takes the tenant's key as `--team-id`, and `permission:create-role` creates the super-admin role without one.

Every role is given under a tenant, so a check outside one is its policy's alone: the panel's access rule, which runs before the tenant is known, and the pages outside a tenant, such as the one that registers a tenant.

The boot fails when the panel's tenants and Spatie's teams don't match: a panel with tenants and teams off, or teams on in a panel without tenants, under which Spatie gives no role. It fails too when Spatie's wildcards are on.

## Configuration

laravel-permission reads its settings from the environment, such as `PERMISSION_TEAMS`, `PERMISSION_EVENTS` and `PERMISSION_CACHE_STORE`, and its [documentation](https://spatie.be/docs/laravel-permission-rust) lists them. Leave `PERMISSION_WILDCARD` unset.

`Permissions::cluster::<C>()` files the roles page in a cluster instead of a sidebar group.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/rust/docs/0.x/localization), which come before the plugin's:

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

The `compatibility` workflow runs the [plugin directory](https://github.com/halogenhq/plugins)'s check on each Halogen release that the crate allows. The check signs in `CheckUser`.

## Development

The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/permissions cargo test
DATABASE_URL=mysql://root@127.0.0.1/permissions cargo test
DATABASE_URL=mariadb://root@127.0.0.1/permissions cargo test
```

halogen enables laravel-rust's `database` feature, which compiles only beside a driver, and leaves the driver to the application. The tests take SQLite's, PostgreSQL's and MySQL's, which serves MariaDB too, from the dev-dependencies, and a check of the crate alone takes SQLite's through the `database-sqlite` feature, as its workflows and docs.rs do.

## License

Licensed under the [MIT license](LICENSE).
