# Halogen Media Library for Laravel Go

Upload images and files to the records of your [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-medialibrary](https://github.com/spatie/laravel-medialibrary-go).

## Install

You need Halogen at the same version, and ImageMagick 7 on the machine that runs your queue.

```shell
go get github.com/halogenhq/halogen-media-library/go
```

Say who may open the Media page, and who may rename and delete files there:

```go
func (u User) CanViewMedia() bool   { return u.IsStaff() }
func (u User) CanManageMedia() bool { return u.IsEditor() }
```

The page lists the files of every record and every tenant, so allow only your own staff.

Add the plugin to the panel, in `admin/panel.go`:

```go
import medialibrary "github.com/halogenhq/halogen-media-library/go"

halogen.NewPanel("admin", policies.ViewPanel).
	Plugins(medialibrary.New[models.User]().NavigationGroup("Events"))
```

Run `migrate`, which creates the `media` table. Then run a queue worker, which makes the thumbnails:

```shell
laravel queue:work
```

Thumbnails of PDF, SVG and video files need other programs too. Spatie lists them in the [requirements](https://github.com/spatie/laravel-medialibrary-go/blob/main/docs/requirements.md).

## Define a collection

A collection says which files a record takes and which smaller versions, called conversions, to make of them:

```go
func Photos() spatie.Collection {
	return spatie.Collection{
		Name:             "photos",
		AcceptsMIMETypes: []string{"image/jpeg", "image/png", "image/webp"},
		Conversions: func(spatie.Media) []spatie.Conversion {
			return []spatie.Conversion{{Name: "thumb", Width: 320}}
		},
	}
}
```

Always name the types that you accept. A collection without them takes any file.

Register the collection for the model in `bootstrap/app.go`. If you list Spatie's package yourself, as here, the panel uses yours:

```go
import spatie "github.com/spatie/laravel-medialibrary-go"

Packages: []laravel.Package{
	spatie.New(func(cfg *spatie.Config) {
		cfg.Profiles["meetup"] = spatie.StaticProfile{MediaCollections: []spatie.Collection{collections.Photos()}}
	}),
	admin.Panel(),
},
```

## Add the field

Add a field tagged `db:"-"` to the model. Its json name is the form field's name:

```go
type Meetup struct {
	ID     int64                    `json:"id"`
	Title  string                   `json:"title"`
	Photos []medialibrary.MediaItem `json:"photos" db:"-"`
}
```

Then pass a pointer to it, with the collection:

```go
photos := medialibrary.NewMediaCollection[models.Meetup](collections.Photos()).
	Preview("thumb").MaxFiles(12).Reorderable().ImageEditor()

form.New(
	form.NewTextInput(&m.Title),
	medialibrary.NewMediaUpload(&m.Photos, photos).Label("Photos"),
)
```

The field takes every setter of a field. Whoever may edit the record may change its files.

| `MediaCollection` | What it does |
|---|---|
| `Preview(conversion)` | Shows this conversion of each file. Until it's made, an image shows its original |
| `MaxFiles(count)` | Allows at most `count` files |
| `MaxSize(kilobytes)` | Allows files of at most `kilobytes`. `MEDIA_MAX_FILE_SIZE` applies too |
| `Reorderable()` | Lets the user change the order |
| `ImageEditor()` | Lets the user crop an image |
| `ExistingMedia()` | Lets the user [choose an existing file](#choose-an-existing-file) |
| `Visibility(schema.FileVisibility)` | Serves the files at permanent URLs, or at links that expire |

The collection's own `OnlyKeepLatest` also limits the field.

A save applies all the changes at once: uploads, names, order, crops and deletions. If the save fails, the uploaded files are removed. A crop changes the conversions and keeps the original, so you can crop again later.

## Choose an existing file

A field with `ExistingMedia()` has a **Choose existing files** button. It opens a window with the newest files of every record, which the user can search by name. The window shows the files that the collection takes, by their type and size.

```go
medialibrary.NewMediaCollection[models.Meetup](collections.Photos()).Preview("thumb").MaxFiles(12).ExistingMedia()
```

A save copies the file, so a later change of one record leaves the other alone. The copy keeps the file's custom properties and its crop.

Only users with `CanViewMedia` see the button. Others find no file, and a save refuses one that they name.

The window follows the Media page, which lists every file. A hook in `Panel.AuthorizeFunc` that refuses `MediaPolicy::view` hides no file in either.

- A chosen file can be cropped after the save.
- The copy lies on the collection's own disk. A file from a private disk is public in a public collection.

In a panel with tenants, the window shows the files of every tenant, as the Media page does. `AcrossTenants()` accepts both.

## Show the images

Use Halogen's image column and entry. Each file's name is its text, and a file that a browser doesn't draw shows as an icon.

On the record page, pass the pointer that the field takes:

```go
entries.New(
	entries.NewTextEntry(&m.Title),
	entries.NewRelatedImageEntry(&m.Photos).Square().Wrap(),
)
```

In a list, pass the collection. This one shows up to three images for each record:

```go
table.New(
	table.NewTextColumn(&m.Title),
	table.NewRelatedImageColumn("photos", photos).Square().Limit(3),
)
```

If the field has a `VisibleFor`, give the column the same one.

## Public and private files

Files on the disk named `public` are public. Files on any other disk are private. `Visibility(..)` changes this for one collection.

- A public file shows at its disk's URL.
- A private file shows at a link that expires after thirty minutes, and only people who can see the record get the link. This works on every disk, also on one that can't sign URLs.

If the files are on another host, such as S3, allow the host as an image source:

```go
halogen.NewPanel("admin", policies.ViewPanel).
	ContentSecurityPolicy(halogen.DirectiveImgSrc, "https://media.example.com")
```

## The Media page

The Media page, at `/admin/media-library`, lists the files of every collection, newest first. Each one shows the title of its record, with a link, to a user who may open that record. You can search by name, and filter by the kind of record, collection and type. Each file has these actions:

- **Download** the original.
- **Rename** it. The name of the file on the disk stays the same.
- **Regenerate conversions**, at most three times an hour for each user and file.
- **Delete** the file.

| `Plugin` | What it does |
|---|---|
| `NavigationGroup(group)` | Puts the page in this sidebar group |
| `NavigationLabel(label)` | Names the page in the sidebar, "Media" by default |
| `Cluster(cluster)` | Puts the page in a cluster instead of a group |
| `Preview(conversion)` | Chooses the conversion that the page shows |
| `AcrossTenants()` | Allows the page in a panel with tenants |

Spatie's own settings, such as `MEDIA_DISK`, `MEDIA_MAX_FILE_SIZE` and `MEDIA_QUEUE`, are in [its documentation](https://github.com/spatie/laravel-medialibrary-go/tree/main/docs).

## Tenants

A record's files follow the record, so the field, the column and the entry are safe in a panel with tenants.

The Media page isn't split by tenant. A panel with tenants doesn't start until you accept this with `AcrossTenants()`. Use it only where everyone who can open the page may see the files of every tenant:

```go
halogen.NewPanel("platform", policies.ViewPlatform).
	Tenant[models.Team]().
	Plugins(medialibrary.New[models.User]().AcrossTenants())
```

## Roles

If you give abilities to roles, with [Halogen Permissions](https://halogenhq.dev/plugins/permissions) or `Panel.AuthorizeFunc`, these are the Media page's:

| Ability | Allows | Without roles |
|---|---|---|
| `MediaPolicy::view_any` | Opening the page, and choosing an existing file | `CanViewMedia` |
| `MediaPolicy::delete` | **Delete** | `CanManageMedia` |
| `DownloadMedia::authorize` | **Download** | `CanViewMedia` |
| `RenameMedia::authorize` | **Rename** | `CanManageMedia` |
| `RegenerateConversions::authorize` | **Regenerate conversions** | `CanManageMedia` |

`MediaPolicy::view`, `MediaPolicy::create` and `MediaPolicy::update` are in the list too, but the page doesn't use them.

The panel doesn't start if a policy of yours goes by `MediaPolicy` too. This happens with a resource over Spatie's `Media` model, so give its policy an `Owner`.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

```json
{
    "No media": "Sin archivos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- An import can't fill the field.
- A deleted file can't be restored.
- Only Spatie's default store and database connection work. With another `Config.Store`, such as `PHPStore`, or a `Config.Connection`, your files don't show.
- Spatie's package reads an uploaded file whole into memory, up to `MEDIA_MAX_FILE_SIZE`.
- The components of Media Library Pro aren't included.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-media-library |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE). The upload field is built with [Lit](https://lit.dev) and draws [Lucide](https://lucide.dev)'s icons, whose licenses are in [`dist/licenses.md`](dist/licenses.md).
