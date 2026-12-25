# Contributing

## List a plugin

The directory opens to outside authors with Halogen 0.5.0. Until then it holds Halogen's own listings, and a pull request from anyone else waits for that release.

A listing is a plugin, a theme, an icon set or a kit, which is a starter application. Any of them is free or paid. Open a pull request that adds its folder, and your author's folder if the directory doesn't have it yet:

```
listings/link-checker/
  listing.toml
  cover-light.webp
  cover-dark.webp
  screenshots/
    report-light.webp
    report-dark.webp
    report-phone-light.webp
    report-phone-dark.webp
authors/ada/
  author.toml
  avatar.webp
```

The pull request changes nothing outside `listings/` and `authors/`.

### The listing

```toml
id = "link-checker"
type = "plugin"
name = "Link Checker"
description = "Finds broken links in your records and lists them by resource."
categories = ["operations", "content-and-media"]
repository = "https://github.com/acme/halogen-link-checker"
docs = "https://acme.example.com/link-checker"
authors = ["ada"]

[price]
model = "free"

[languages.rust]
crate = "halogen-link-checker"

[languages.go]
module = "github.com/acme/halogen-link-checker/go"
level = "partial"
notes = "No scheduled checks yet."

[disclosures]
network = true
external_services = []
telemetry = false

[cover]
alt = "The broken links report: three links of a post, each with its status and the record that holds it"

[[screenshots]]
name = "report"
viewport = "desktop"
alt = "The broken links report, grouped by resource, with Check again"
caption = "The report"

[[screenshots]]
name = "report-phone"
viewport = "phone"
alt = "The broken links report on a phone"
caption = "On a phone"
```

| Key | Value |
|---|---|
| `id` | The package's name without a leading `halogen-`, which is also the plugin's ID in a panel and the folder's name. A Composer package's vendor counts as its prefix, and may be left out: `acme/halogen-seo` is `acme-halogen-seo` or `seo` |
| `type` | `plugin`, `theme`, `icon-set` or `kit` |
| `name` | At most 50 characters |
| `description` | At most 120 characters of plain text |
| `categories` | A plugin's one to three of `fields`, `columns-and-entries`, `filters`, `actions`, `widgets-and-charts`, `pages-and-views`, `auth-and-access`, `content-and-media`, `localization`, `operations`, `integrations` and `developer-tools`. Other types have none |
| `repository` | Where the source lives, public for a free listing |
| `docs` | A page that anyone can read, for a paid listing too |
| `authors` | GitHub logins in lowercase, each with a folder in `authors/` |
| `price` | `model = "free"`, or `model = "paid"` with `amount`, `currency` (its ISO 4217 code, such as `"USD"`), `period` (`"once"`, `"year"` or `"month"`) and the `url` that sells it |
| `languages` | The package in each language, as the type below says. `level = "partial"` and `notes` say what one lacks |
| `disclosures` | Whether it calls anything outside the application, the services that it needs, and whether it reports its own use |
| `cover` | The cover's `alt` text, at most 160 characters |
| `screenshots` | One to eight, at least one of them `desktop`: each a `name`, a `viewport` (`desktop` or `phone`), an `alt` of at most 160 characters and an optional `caption` of at most 80 |
| `theme` | A theme's `contract`, the version of the theme contract that it targets |
| `abandoned`, `successor` | `abandoned = true` once nobody maintains it, and the ID of the listing that replaces it |

Versions, licenses, owners, what each release requires of Halogen, stars and downloads come from the registries and GitHub, so a release needs no pull request.

### Types

| Type | `[languages.rust]` | `[languages.go]` | `[languages.php]` | Also |
|---|---|---|---|---|
| `plugin` | `crate` | `module` | `package`, as `vendor/name` | `categories` |
| `theme` | `crate` | `module` | `package` | `[theme] contract`, and the screenshots `dashboard`, `list` and `form` |
| `icon-set` | `crate` | `module` | `package` | |
| `kit` | `starter`, the GitHub repository of its application | `starter` | `starter` | |

A theme's three screenshots show The Forge's or your own application's dashboard, a list and a form in the theme, so that themes compare side by side.

The Laravel CLI starts an application from Laravel's own starter kit alone, so a kit's README says how to start from its repository.

### The author

```toml
login = "ada"
name = "Ada Okafor"
bio = "Builds tools for newsrooms. Maintains Link Checker and a few Laravel packages."

[[links]]
label = "acme.example.com"
url = "https://acme.example.com"
```

| Key | Value |
|---|---|
| `login` | The GitHub login in lowercase, which is also the folder's name. An organization is an author too |
| `name` | At most 50 characters |
| `bio` | At most 160 characters of plain text |
| `links` | Up to four, each a `label` and a `url`. The directory links GitHub by itself |

Only that login, or a public member of that organization, opens a pull request that adds or changes an author's folder. Without `avatar.webp`, the directory shows the login's GitHub avatar.

### The images

Every listing has a cover and its screenshots, each in a light and a dark variant, Halogen's own listings too.

| File | Pixels | Format | At most |
|---|---|---|---|
| `cover-light.webp`, `cover-dark.webp` | Exactly 1600 × 1000 | WebP | 200,000 bytes |
| `screenshots/<name>-light.webp`, `-dark.webp` of a `desktop` screenshot | Exactly 2880 × 1800, a 1440 × 900 window at 2x | WebP | 600,000 bytes |
| `screenshots/<name>-light.webp`, `-dark.webp` of a `phone` screenshot | Exactly 1170 × 2532, a 390 × 844 screen at 3x | WebP | 400,000 bytes |
| `authors/<login>/avatar.webp` | Exactly 512 × 512 | WebP | 100,000 bytes |

The check reads the format from the file's bytes and the size from its header, and refuses a missing variant or any other file in the folder.

What the maintainer looks at before merging:

- **The cover shows the listing's own screen,** cropped to what it adds and readable at 400 pixels wide.
- **No logo, slogan or text** that the card already shows, such as the name.
- **No other application,** and no personal data: seed your screens with made-up people.
- **Both variants show the same thing,** in the panel's light and dark modes.

`tools/cover` holds the template that Halogen's own covers use: the telling part of the screen in a frame, on the site's ground, running off the right and bottom edges. Take a 640 × 400 crop of your screen at 3x in each mode, then render both variants into the listing's folder:

```shell
npx playwright install chromium
node tools/cover/render.ts crop-light.png crop-dark.png listings/link-checker
```

The template is a choice, not a rule: any cover that meets the spec and the guidelines is fine.

### What the checks ask

- **Name:** `<vendor>-halogen-<name>`, or `halogen-<name>` when the name is specific. A Composer package is `<vendor>/halogen-<name>`. The packages in every language share the name, and nothing in it suggests an official listing. The ID isn't `authors`, which is a page of the directory.
- **Package:** it's on crates.io, pkg.go.dev or Packagist, its latest release depends on Halogen, and it isn't yanked, retracted, deprecated or abandoned. A Composer package's releases are tags that are semantic versions.
- **Owner of a crate:** you're one of its owners on crates.io by your own account, whose username is your GitHub login. A team doesn't count.
- **Owner of a module, a Composer package or a kit's repository:** the repository is yours, or its `CODEOWNERS` on the default branch names you, not a team, for `*` or for the module's directory. A Composer package's repository is the source of its latest release on Packagist.
- **Versions:** the latest releases in every language have the same major and minor version.
- **License:** a free listing has a public repository and a license that the OSI approves.
- **Authors:** each login of `authors` has its folder, which its own login or organization added.
- **Images:** each is there, in its two variants, to the spec above.
- **Build:** the repository's `.github/workflows/compatibility.yml` calls the [directory's check](README.md#check-a-plugin-in-its-own-ci), and the package passes it on its latest release, in the mode of its type: `plugin`, `theme` or `icon-set`. A kit's starter is checked from its repository, with no workflow of yours.

A paid package that isn't public skips the registry's checks and the build, and the directory shows it as not checked.

After the listing is merged, the directory runs the same check each night on every Halogen release that your latest release allows and each engine, and shows the results on its page.

`listing` needs no approval. `build` waits for a maintainer's on your first pull request.

### Check a plugin that needs the host's types

The check's application has a user of its own, the plugin's tables, the test kit's database notifications, which a queued action needs, and nothing else of a host. A plugin that asks the host for an ability of its user, or for a resource, exports types for the check that answer it. Its `compatibility.yml` names them.

In Rust, the crate exports a user type that implements `Authenticatable` and the plugin's trait, and `plugin` names it in brackets. The check signs in its `Default`. An alias fills a type parameter with a resource of the crate's own, here `Posts`. A user type of the crate's own needs Halogen 0.5 or later, whose test kit takes any user.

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

A plugin that shows its page only to a user with rows of its own, such as one with a role, writes them in that method, on Laravel's `Authenticated` event.

A package that has no plugin, since its application extends a class of it, has one for the check, which registers a page of that class.

A package that sets what only an application may, such as the panel's `translationDriver()`, has a static method that takes the panel and returns it, and its job has `mode: panel`.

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

A plugin that asks nothing of the user leaves the brackets out, and the check signs in the test kit's `FixtureUser`.

A plugin without a type parameter needs no alias, and `plugin` stays its type.

In Go, the module exports a user type with the methods that the plugin asks for, and `plugin` names it in brackets. It has an `ID` field, by which Halogen's queued work keeps the user, and its zero value signs in. A constructor without arguments gives the plugin a resource of the module's own.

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

A plugin whose `New` takes no argument needs no second constructor: `announcements.New[announcements.CheckUser]`. One that takes a resource and asks nothing of the user leaves the brackets out.

In PHP, the package has a user model that implements the plugin's interface, and `plugin` names it in brackets after the static method that makes the plugin. The model is the application's `AUTH_MODEL`, and an instance made without arguments signs in, so it has an ID and no row.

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

A plugin that asks the host's gates for an ability, or takes a resource, has a second static method for the check that defines the gates and makes the plugin.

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

A plugin that shows its page only to a user with rows of its own, such as one with a role, writes them in that method, on Laravel's `Authenticated` event.

A package that has no plugin, since its application extends a class of it, has one for the check, which registers a page of that class.

A package that sets what only an application may, such as the panel's `translationDriver()`, has a static method that takes the panel and returns it, and its job has `mode: panel`.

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

A plugin that asks nothing of the user leaves the brackets out, and the check signs in the `App\Models\User` of Laravel's skeleton, which has a row. The panel has database notifications where the user model has Laravel's `Notifiable`, so a plugin with a queued action uses it on its own. The model and the method are in the released package, outside what `export-ignore` leaves out.

These types read no table but the plugin's, since the check's database has no other. What a host's model would answer, such as the slugs of its posts, they answer with fixed values.

### The review

A maintainer reads each pull request that passes and merges it by hand. The listing describes what it lists truthfully, it isn't spam or an impersonation, its images follow the guidelines above, and its docs are in order. Nobody reviews the code.

An owner changes or removes a listing the same way.

## What a plugin should do

- Put its routes behind the panel's authentication and its own policy. No route without them reads private data or writes.
- Ask for consent before any tracking. Load no remote code, and don't update itself.
- Disclose what the code does, and change the listing when that changes.
- Style with Halogen's tokens, in light and dark mode, with no axe violation.
- Take its labels from a catalog.
- Have a test that boots it in a panel, and tests of its routes.
- Ship a README, a changelog, a table of the Halogen versions that it supports, and screenshots in both modes.

A reported listing that breaks these is labeled, and removed when it's malicious.

## Publish an advisory

Report a vulnerability to the plugin's maintainers in private. Once a release has the fix, or the problem is public, add an entry to `advisories.toml` in a pull request, or open an [issue](https://github.com/halogenhq/plugins/issues/new?template=advisory.yml).

```toml
[[advisory]]
id = "HALOGEN-2026-0001"
plugin = "link-checker"
summary = "The report page shows the titles of records that the policy hides"
severity = "high"
url = "https://github.com/acme/halogen-link-checker/security/advisories/GHSA-xxxx-xxxx-xxxx"
languages = ["rust"]
affected = [{ introduced = "0.2.0", fixed = "0.2.4" }]
```

| Key | Value |
|---|---|
| `id` | `HALOGEN-<year>-<number>`, the next free number of the year |
| `plugin` | The plugin's ID, listed or not |
| `summary` | One sentence without its full stop, at most 200 characters |
| `severity` | `low`, `medium`, `high` or `critical` |
| `languages` | `rust`, `go` or `php`. Every language without it. Languages with different fixes take an entry each, under one ID |
| `affected` | Ranges in order. No `introduced` means every earlier version, and no `fixed` means that no release has the fix |

A version is `major.minor.patch` with an optional prerelease, and no leading `v` or build metadata.

## Takedowns and appeals

Open an issue with the [takedown](https://github.com/halogenhq/plugins/issues/new?template=takedown.yml) or the [appeal](https://github.com/halogenhq/plugins/issues/new?template=appeal.yml) form.

## Change the checks

A pull request that changes the code touches no listing, no author and no advisory. [README.md](README.md#work-on-the-checks) has the commands.
