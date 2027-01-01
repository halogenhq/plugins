# Contributing

## List a plugin

You can list a plugin, a theme, an icon set or a kit, which is a starter application. It can be free or paid.

Open a pull request that adds a folder for it. The first time, add a folder for yourself too:

```
listings/link-checker/
  listing.toml
  screenshots/
    report-light.webp
authors/ada/
  author.toml
```

Don't change anything outside `listings/` and `authors/`.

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

[[screenshots]]
name = "report"
viewport = "desktop"
alt = "The broken links report, grouped by resource, with Check again"
caption = "The report"
```

| Key | Value |
|---|---|
| `id` | The package's name without a leading `halogen-`, which is also the plugin's ID in a panel and the folder's name. For `acme/halogen-seo` in PHP, it's `acme-halogen-seo` or `seo` |
| `type` | `plugin`, `theme`, `icon-set` or `kit` |
| `name` | At most 50 characters |
| `description` | At most 120 characters of plain text |
| `categories` | A plugin's one to three of `fields`, `columns-and-entries`, `filters`, `actions`, `widgets-and-charts`, `pages-and-views`, `auth-and-access`, `content-and-media`, `localization`, `operations`, `integrations` and `developer-tools`. Other types have none |
| `repository` | Where the source lives, public for a free listing |
| `docs` | A page that anyone can read, for a paid listing too |
| `authors` | GitHub logins in lowercase, each with a folder in `authors/` |
| `price` | `model = "free"`, or `model = "paid"` with `amount`, `currency` (its ISO 4217 code, such as `"USD"`), `period` (`"once"`, `"year"` or `"month"`) and the `url` that sells it |
| `languages` | The package in each language, as the type below says. `level = "partial"` and `notes` say what one lacks. A crate that needs a feature of the application's choice names one in `features`, for the install command, and a crate that is released from another repository names it in `source` |
| `disclosures` | Whether it calls anything outside the application, the services that it needs, and whether it reports its own use |
| `cover` | Optional: the `alt` text of [your own cover](#a-cover-of-your-own), at most 160 characters |
| `screenshots` | One to eight, at least one of them `desktop`: each a `name`, a `viewport` (`desktop` or `phone`), an `alt` of at most 160 characters and an optional `caption` of at most 80 |
| `theme` | A theme's `contract`, the version of the theme contract that it targets |
| `abandoned`, `successor` | `abandoned = true` once nobody maintains it, and the ID of the listing that replaces it |

You don't write versions, licenses, stars or downloads. They come from the registries and GitHub, so a release needs no pull request.

### Types

| Type | `[languages.rust]` | `[languages.go]` | `[languages.php]` | Also |
|---|---|---|---|---|
| `plugin` | `crate` | `module` | `package`, as `vendor/name` | `categories` |
| `theme` | `crate` | `module` | `package` | `[theme] contract`, and the screenshots `dashboard`, `list` and `form` |
| `icon-set` | `crate` | `module` | `package` | |
| `kit` | `starter`, the GitHub repository of its application | `starter` | `starter` | |

A theme's three screenshots show a dashboard, a list and a form in that theme, from [The Forge](https://demo.halogenhq.dev) or your own application.

A kit's README says how to start an application from its repository.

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

Only you can add or change your folder. For an organization, any public member can. Without `avatar.webp`, the directory shows your GitHub avatar.

### The images

One desktop screenshot is enough. Every image is a WebP:

| File | Pixels | At most |
|---|---|---|
| `screenshots/<name>-light.webp` of a `desktop` screenshot | At least 1440 wide | 600,000 bytes |
| `screenshots/<name>-light.webp` of a `phone` screenshot | At least 1170 wide | 400,000 bytes |
| `cover-light.webp`, optional | Exactly 1600 × 1000 | 200,000 bytes |
| `authors/<login>/avatar.webp`, optional | Exactly 512 × 512 | 100,000 bytes |

- **Height:** any. The directory cuts a long page and shows its top, in the shape of a 1440 × 900 window or a 390 × 844 phone.
- **Dark mode:** add `-dark.webp` beside a `-light.webp`, in the same size. Without it, the light image shows in both modes. A theme needs it for each screenshot.

### A cover of your own

Your card shows the first desktop screenshot. To show something else, add `cover-light.webp` and its `alt` text:

```toml
[cover]
alt = "Three broken links of a post, each with its status"
```

A good cover:

- shows your own screen, cropped to what the listing adds
- is readable at 400 pixels wide
- has no logo, slogan or name, since the card shows the name already
- shows no other application and no real person's data
- shows the same thing in both modes, if it has a dark variant

To make one in the style of Halogen's own covers, take a 640 × 400 crop of your screen at 3x in each mode, then run:

```shell
npm ci
npx playwright install chromium
node tools/cover/render.ts crop-light.png crop-dark.png listings/link-checker
```

### What the checks ask

- **Name:** `<vendor>-halogen-<name>`, or `halogen-<name>` if the name is specific. In PHP it's `<vendor>/halogen-<name>`. Use the same name in every language. It can't look like an official listing, and the ID can't be `authors`.
- **Package:** it's on crates.io, pkg.go.dev or Packagist, and its latest release depends on Halogen and isn't yanked, retracted, deprecated or abandoned. The tags of a Composer package are semantic versions.
- **Owner of a crate:** you're an owner on crates.io with your own account, not through a team.
- **Owner of a module, a Composer package or a kit:** the repository is yours, or `CODEOWNERS` on its default branch names you for `*` or for the module's directory. A team doesn't count. A Composer package's repository is the source of its latest release on Packagist.
- **Versions:** the latest releases in every language have the same major and minor version.
- **License:** a free listing has a public repository and a license that the OSI approves.
- **Build:** your repository runs [the directory's check](docs/checks.md) in `.github/workflows/compatibility.yml`, and your latest release passes it. A kit needs no workflow.

A paid package that isn't public skips the build and the checks of the registries. The directory shows it as not checked.

On your first pull request, a maintainer has to start the build.

### The review

A maintainer reads each pull request that passes, and merges it by hand. They check that the listing is true, isn't spam and doesn't pose as someone else's, and that the images and the docs are in order. Nobody reviews your code.

To change or remove your listing, open another pull request.

### Check a plugin that needs the host's types

If your plugin asks the user model for a method, or takes a resource, the check needs types to stand in for them. See [types for the check](docs/checks.md#types-for-the-check).

## What a plugin should do

- Keep its routes behind the panel's authentication and its own policy, if they read private data or write.
- Ask before it tracks anyone. Load no remote code, and don't update itself.
- Say in the listing what the code does, and change the listing when that changes.
- Use Halogen's design tokens, work in light and dark mode, and have no axe violation.
- Take its labels from a translation catalog.
- Have a test that starts it in a panel, and tests of its routes.
- Have a README, a changelog, a table of the Halogen versions it supports, and screenshots.

If someone reports a listing that breaks these, the directory labels it. A malicious one is removed.

## Publish an advisory

First report the vulnerability in private to the people who maintain the plugin. Once a release has the fix, or the problem is public, add it to `advisories.toml` in a pull request, or open an [issue](https://github.com/halogenhq/plugins/issues/new?template=advisory.yml). `halogen:doctor --advisories` then warns applications on an affected version.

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

Write a version as `major.minor.patch`, with a prerelease if it has one, and without a leading `v`.

## Takedowns and appeals

Open an issue with the [takedown](https://github.com/halogenhq/plugins/issues/new?template=takedown.yml) or the [appeal](https://github.com/halogenhq/plugins/issues/new?template=appeal.yml) form.

## Change the checks

[Work on the checks](docs/directory.md#work-on-the-checks) has the commands. Don't change a listing, an author or an advisory in the same pull request.
