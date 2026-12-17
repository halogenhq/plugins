# Contributing

## List a plugin

Open a pull request with two files and nothing else:

- `listings/<id>.toml`, in the format below
- `listings/<id>.png` or `listings/<id>.webp`: 16:9, at least 1600×900, at most 2 MB

```toml
id = "link-checker"
name = "Link Checker"
kind = "plugin"
categories = ["operations", "content-and-media"]
description = "Finds broken links in your records and lists them by resource."
repository = "https://github.com/acme/halogen-link-checker"
docs = "https://acme.example.com/link-checker"
authors = ["ada"]

[pricing]
type = "free"

[editions.rust]
crate = "halogen-link-checker"

[editions.go]
module = "github.com/acme/halogen-link-checker/go"
level = "partial"
notes = "No scheduled checks yet."

[disclosures]
network = true
external_services = []
telemetry = false
```

| Key | Value |
|---|---|
| `id` | The package's name without a leading `halogen-`, which is also the plugin's ID in a panel |
| `kind` | `plugin` or `theme` |
| `categories` | One to three of `fields`, `columns-and-entries`, `filters`, `actions`, `widgets-and-charts`, `pages-and-views`, `auth-and-access`, `content-and-media`, `localization`, `operations`, `integrations`, `developer-tools`, `kits`, `themes`, `icon-sets` |
| `description` | At most 120 characters of plain text |
| `docs` | A page that anyone can read, for a paid plugin too |
| `authors` | GitHub logins |
| `pricing` | `type = "free"`, or `type = "paid"` with the `url` that sells it |
| `editions` | The package of each edition. `level = "partial"` and `notes` say what one lacks |
| `disclosures` | Whether the plugin calls anything outside the application, the services that it needs, and whether it reports its own use |
| `abandoned`, `successor` | `abandoned = true` once nobody maintains it, and the ID of the listing that replaces it |

Versions, licenses, owners and what each release requires of Halogen come from the registries, so a release needs no pull request.

### What the checks ask

- **Name:** `<vendor>-halogen-<name>`, or `halogen-<name>` when the name is specific. Both editions share it, and nothing in it suggests an official plugin. The ID isn't one of the site's own pages: `advisories`, `built-in`, `compatibility` or `pagefind`.
- **Package:** it's on crates.io or pkg.go.dev, its latest release depends on Halogen, and that release isn't yanked, retracted or deprecated.
- **Owner of a crate:** you're one of its owners on crates.io by your own account, whose username is your GitHub login. A team doesn't count.
- **Owner of a module:** the repository is yours, or its `CODEOWNERS` on the default branch names you, not a team, for `*` or for the module's directory.
- **Editions:** the latest releases of both have the same major and minor version.
- **License:** a free plugin has a public repository and a license that the OSI approves.
- **Build:** the repository's `.github/workflows/compatibility.yml` calls the [directory's check](README.md#check-a-plugin-in-its-own-ci), and the plugin passes it on its latest release.

A paid package that isn't public skips the registry's checks and the build.

A theme can't be listed yet: `build` refuses it until themes have a check of their own.

`listing` needs no approval. `build` waits for a maintainer's on your first pull request.

### Check a plugin that needs the host's types

The check's application has a user of its own, the plugin's tables and nothing else of a host. A plugin that asks the host for an ability of its user, or for a resource, exports types for the check that answer it. Its `compatibility.yml` names them.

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

These types read no table but the plugin's, since the check's database has no other. What a host's model would answer, such as the slugs of its posts, they answer with fixed values.

### The review

A maintainer reads each pull request that passes and merges it by hand. The listing describes the plugin truthfully, it isn't spam or an impersonation, and its image and docs are in order. Nobody reviews the plugin's code.

An owner changes or removes a listing the same way.

## What a plugin should do

- Put its routes behind the panel's authentication and its own policy. No route without them reads private data or writes.
- Ask for consent before any tracking. Load no remote code, and don't update itself.
- Disclose what the code does, and change the listing when that changes.
- Style with Halogen's tokens, in light and dark mode, with no axe violation.
- Take its labels from a catalog.
- Have a test that boots it in a panel, and tests of its routes.
- Ship a README, a changelog, a table of the Halogen versions that it supports, and screenshots in both modes.

A reported plugin that breaks these is labeled, and removed when it's malicious.

## Publish an advisory

Report a vulnerability to the plugin's maintainers in private. Once a release has the fix, or the problem is public, add an entry to `advisories.toml` in a pull request, or open an [issue](https://github.com/halogenhq/plugins/issues/new?template=advisory.yml).

```toml
[[advisory]]
id = "HALOGEN-2026-0001"
plugin = "link-checker"
summary = "The report page shows the titles of records that the policy hides"
severity = "high"
url = "https://github.com/acme/halogen-link-checker/security/advisories/GHSA-xxxx-xxxx-xxxx"
editions = ["rust"]
affected = [{ introduced = "0.2.0", fixed = "0.2.4" }]
```

| Key | Value |
|---|---|
| `id` | `HALOGEN-<year>-<number>`, the next free number of the year |
| `plugin` | The plugin's ID, listed or not |
| `summary` | One sentence without its full stop, at most 200 characters |
| `severity` | `low`, `medium`, `high` or `critical` |
| `editions` | `rust` or `go`. Both without it. Editions with different fixes take an entry each, under one ID |
| `affected` | Ranges in order. No `introduced` means every earlier version, and no `fixed` means that no release has the fix |

A version is `major.minor.patch` with an optional prerelease, and no leading `v` or build metadata.

## Takedowns and appeals

Open an issue with the [takedown](https://github.com/halogenhq/plugins/issues/new?template=takedown.yml) or the [appeal](https://github.com/halogenhq/plugins/issues/new?template=appeal.yml) form.

## Change the checks

A pull request that changes the code touches no listing and no advisory. [README.md](README.md#work-on-the-checks) has the commands.
