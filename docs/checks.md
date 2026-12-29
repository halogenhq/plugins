# The directory's check

Every listing passes this check before it's merged, and again each night after that. Run it in your own CI too, so you know before you release.

## Check a plugin in your CI

`make:halogen-plugin` writes this file for you, `.github/workflows/compatibility.yml`:

```yaml
name: compatibility

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  rust:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v2
    with:
      language: rust
      package: halogen-link-checker
      plugin: halogen_link_checker::LinkChecker
  go:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v2
    with:
      language: go
      package: github.com/acme/halogen-link-checker/go
      plugin: linkchecker.New
  php:
    uses: halogenhq/plugins/.github/workflows/compatibility.yml@v2
    with:
      language: php
      package: acme/halogen-link-checker
      plugin: Acme\LinkChecker\LinkChecker::make
```

| Input | Value |
|---|---|
| `language` | `rust`, `go` or `php` |
| `package` | The crate, the module's path, the Composer package, or a kit's repository as `owner/name` |
| `plugin` | The plugin's type, which implements `Default`, or in Go and PHP its constructor, which takes no argument. `halogen_link_checker::LinkChecker[halogen_link_checker::CheckUser]`, `linkchecker.New[linkchecker.CheckUser]` and `Acme\LinkChecker\LinkChecker::make[Acme\LinkChecker\CheckUser]` check it over a user type of the package's own. A theme's type or constructor. A kit has none |
| `renderers` | The renderers that the plugin has components for, by ID and separated by commas. Without it, every renderer |
| `version` | A published version to check instead of the repository |
| `mode` | `plugin`, the default, `theme`, `icon-set` or `kit`. In PHP also `panel`, for a [package that sets up the panel](#in-php) |
| `engines` | The engines of a plugin or a kit, separated by commas: without it, `sqlite,postgres,mysql,mariadb` |
| `halogen`, `laravel` | One Halogen release, and one Laravel release, to check on instead of every one |
| `record` | The name that `checks.yml` uploads each result under. Nothing is uploaded without it |

If your workflow uses `@v1`, change it to `@v2` and rename `edition:` to `language:`.

## What has to pass

| Type | What passes |
|---|---|
| Plugin | It starts in a panel, runs its migrations, passes the test kit's conformance check on each renderer and serves the panel's first page, on each database. In PHP, every page of the panel's navigation has to open |
| Theme | `assert_theme_conforms` in Rust, `AssertThemeConforms` in Go or `assertThemeConforms` in PHP, on each renderer |
| Icon set | `assert_icon_set_conforms` in Rust, `AssertIconSetConforms` in Go or `assertIconSetConforms` in PHP. It has an icon for every place where the panel shows one of its own, and the panel draws them on each renderer |
| Kit | Its application builds, migrates and serves its first page on each database, on the Halogen and Laravel versions that it locks |

## Which versions it runs on

- **A crate:** every Halogen release from 0.4.0 that your requirement allows and that isn't yanked.
- **A module:** the Halogen version in your `go.mod`, and each later release that is compatible with it.
- **A Composer package:** every stable Halogen release that your `require` allows.
- **Laravel:** the version that the Halogen release requires, and the newest patch of that minor. In PHP, the oldest version that the Halogen release allows, and the newest of each major.

The check fails if no Halogen release fits.

## Types for the check

The check starts your plugin in an empty application. It has a user, your plugin's tables and database notifications, and nothing else. So each of your settings needs a default.

If your plugin asks the user model for a method, or takes a resource, export types that stand in for them, and name them in `compatibility.yml`. They can't read any table but your plugin's own, so let them answer with fixed values.

### In Rust

Export a user type that implements `Authenticatable` and your plugin's trait. Its `Default` signs in. If the plugin has a type parameter, add an alias that fills it, such as with a resource of the crate's own:

```rust
#[doc(hidden)]
pub mod check {
    use laravel::auth::Authenticatable;
    use laravel::hash::PasswordHash;
    use serde::{Deserialize, Serialize};

    #[derive(Clone, Debug, Default, Serialize, Deserialize)]
    pub struct CheckUser {
        pub id: i64,
    }

    impl Authenticatable for CheckUser {
        type Id = i64;

        fn auth_id(&self) -> i64 {
            self.id
        }

        fn auth_password(&self) -> Option<&PasswordHash> {
            None
        }

        fn remember_token(&self) -> Option<&str> {
            None
        }
    }

    impl crate::RedirectsUser for CheckUser {
        fn can_keep_links(&self) -> bool {
            true
        }

        fn can_read_links(&self) -> bool {
            true
        }
    }

    pub type Checked = crate::Redirects<Posts>;
}
```

```yaml
plugin: halogen_redirects::check::Checked[halogen_redirects::check::CheckUser]
```

- If your plugin asks nothing of the user, leave out the brackets.
- If it has no type parameter, or each has a default, leave out the alias.
- If its only type parameter is the user, name it in place of an alias: `halogen_flags::Flags<halogen_flags::CheckUser>[halogen_flags::CheckUser]`.
- Your own user type needs Halogen 0.5 or later.

### In Go

Export a user type with an `ID` field and the methods that your plugin asks for. Its zero value signs in. If `New` takes a resource, export a constructor without arguments too, which passes one of the module's own:

```go
type CheckUser struct{ ID int64 }

func (CheckUser) AuthIdentifier() string    { return "1" }
func (CheckUser) AuthPassword() string      { return "" }
func (CheckUser) AuthRememberToken() string { return "" }
func (CheckUser) CanKeepLinks() bool        { return true }
func (CheckUser) CanReadLinks() bool        { return true }

func NewCheck[U User]() *Plugin[U] {
	return New[U](checkPosts[U](), checkLinks{})
}
```

```yaml
plugin: redirects.NewCheck[redirects.CheckUser]
```

- If `New` takes no argument, use it as it is: `announcements.New[announcements.CheckUser]`.
- If your plugin asks nothing of the user, leave out the brackets.

### In PHP

Export a user model that implements your plugin's interface. An instance made without arguments signs in, so give it an ID:

```php
final class CheckUser extends User implements RedirectsUser
{
    protected $attributes = ['id' => 1];

    public function canKeepLinks(): bool
    {
        return true;
    }

    public function canReadLinks(): bool
    {
        return true;
    }
}
```

```yaml
plugin: Acme\Redirects\Redirects::make[Acme\Redirects\CheckUser]
```

If your plugin asks the application's gate, or takes a resource, export a static method that defines the abilities and makes the plugin:

```php
final class CheckRedirects
{
    public static function make(): Redirects
    {
        Gate::define('keepLinks', fn (Authenticatable $user): bool => true);

        return Redirects::make();
    }
}
```

```yaml
plugin: Acme\Redirects\CheckRedirects::make
```

If your package sets something on the panel itself, such as its `translationDriver()`, export a static method that takes the panel and returns it, and set the mode to `panel`:

```php
final class CheckDrafts
{
    public static function on(Panel $panel): Panel
    {
        return $panel->contentLocale('en', 'English')->translationDriver(DraftsDriver::class);
    }
}
```

```yaml
plugin: Acme\Drafts\CheckDrafts::on
mode: panel
```

- If your plugin asks nothing of the user, leave out the brackets. The `App\Models\User` of Laravel's skeleton signs in, and it has a row.
- If a page shows only to a user with rows of their own, such as one with a role, write the rows in that method, on Laravel's `Authenticated` event.
- If your package has no plugin, since applications extend a class of it, export a plugin for the check that registers a page of that class.
- If your plugin has a queued action, add Laravel's `Notifiable` to your user model.
- Keep these classes in the released package. The check installs it as Packagist archives it, without what `.gitattributes` leaves out with `export-ignore`.
