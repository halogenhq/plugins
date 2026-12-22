# halogen-media-library

Spatie's [laravel-medialibrary for Go](https://github.com/spatie/laravel-medialibrary-go) in a [Halogen](https://github.com/halogenhq/halogen) panel. A field uploads, orders, renames, crops and deletes the media of one collection of a record. Thumbnails show them on the View page and in a list. A Media page lists the media of every collection.

## Installation

The module requires Halogen 0.6 on Laravel 0.5:

```shell
go get github.com/halogenhq/halogen-media-library/go
```

Say who sees the Media page and who changes the media there:

```go
func (u User) CanViewMedia() bool   { return u.IsStaff() }
func (u User) CanManageMedia() bool { return u.IsEditor() }
```

The page lists the media of every record and every tenant, so answer for the application's own staff, never for a tenant's administrators. A panel with tenants takes the plugin with `AcrossTenants()` alone, as [the Media page](https://github.com/halogenhq/halogen-media-library/blob/main/go/README.md#the-media-page) says. A grant hook answers before these, as [Roles](https://github.com/halogenhq/halogen-media-library/blob/main/go/README.md#roles) says.

Then add the plugin to the panel, in `admin/panel.go`:

```go
import medialibrary "github.com/halogenhq/halogen-media-library/go"

halogen.NewPanel("admin", policies.ViewPanel).
	Plugins(medialibrary.New[models.User]().NavigationGroup("Events"))
```

The panel brings Spatie's package, with the `media` table's migrations, the library and its commands, unless your application lists its own, as the next section does to configure it. Laravel registers one package of each type, and the application's wins. Run `migrate`, and a queue worker, which makes the conversions:

```shell
laravel queue:work
```

## Define a collection

A collection is Spatie's `Collection`. Its MIME types and its `OnlyKeepLatest` limit are the field's rules, so they live in one place. Define it once:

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

Register it in Spatie's profile of the model, as Spatie's documentation says, in `bootstrap/app.go`. Spatie reads the profile whenever it writes, so it checks each file against the definition and runs its conversions, and so do `media-library:regenerate` and the Media page's **Regenerate conversions**:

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

The model holds the field's value in a field that no column holds, tagged `db:"-"`, whose json name is the field's name:

```go
type Meetup struct {
	ID     int64                    `json:"id"`
	Title  string                   `json:"title"`
	Photos []medialibrary.MediaItem `json:"photos" db:"-"`
}
```

`NewMediaUpload` takes a pointer to it and the collection:

```go
photos := medialibrary.NewMediaCollection[models.Meetup](collections.Photos()).
	Preview("thumb").MaxFiles(12).Reorderable().ImageEditor()

form.New(
	form.NewTextInput(&m.Title),
	medialibrary.NewMediaUpload(&m.Photos, photos).Label("Photos"),
)
```

The field has every setter of a field, and the record's policy decides who changes it, as for any field.

| `MediaCollection` | Does |
|---|---|
| `NewMediaCollection[M](collection)` | The collection that Spatie's `Collection` defines, of the model `M` |
| `Preview(conversion)` | Previews each media with `conversion` once it exists, and with the original before then for an image that the browser draws |
| `MaxFiles(count)` | Holds at most `count` media, kept and new together, below the definition's own limit |
| `MaxSize(kilobytes)` | Takes files of at most `kilobytes`, which the panel's upload route checks before Spatie's `MEDIA_MAX_FILE_SIZE` |
| `Visibility(schema.FileVisibility)` | Serves the media at a permanent URL, or at links that expire |
| `Reorderable()` | Lets the user reorder the media |
| `ImageEditor()` | Lets the user crop an image |

A save keeps the media that the value names, in its order, renames them, applies their crops and deletes the collection's other media. A new file goes through the panel's upload route, named as Spatie names a media, by its file's name without the extension, until the user renames it. The save hands Spatie a stream of it, on the disk that the definition names. Spatie reads the stream whole, up to `MEDIA_MAX_FILE_SIZE`, before it writes the file. If the save rolls back, the field removes the files that it wrote.

The field refuses a UUID that isn't one of the record's media of the collection, at its place, as `photos.1`: any UUID on a create, and another record's on an edit. Its check refuses it before the save writes anything, and on a precognitive request too. The save checks the record's media again, since another save may change them in between. The count is of what stays, the kept media and the new files together. A field whose `MaxFiles` or `MaxSize` is below 1, or whose collection has no name, keeps the panel from booting.

A crop is the media's own `manual-crop` manipulation of every conversion, so the original stays whole and the crop can change.

The edit page's version holds each media's UUID, name and crop, in their order. It leaves out the links, which each read signs again, so only another save's change to the media makes a save from the page a conflict.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/go/docs/0.x/localization), which come before the plugin's:

```json
{
    "No media": "Sin archivos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## Previews and private files

A collection on the disk named `public` is public, and one on any other disk is private, as a `FileUpload`'s files are. `Visibility(..)` says otherwise.

- A public media shows at its disk's URL.
- A private media is never served at a permanent URL. Where its disk signs URLs, S3 or a local disk with a mount, each page gets the disk's temporary URL. Elsewhere, the plugin's route `/media-library/files/{media}/{conversion?}` streams it, behind a signature that only a page of a reader who may see the media hands out.
- A link lasts thirty minutes, as a private `FileUpload`'s does.
- A conversion shows once it exists. Before then, an image that the browser draws shows its original, and any other file shows its name.

Media on another host, such as S3, needs that host in the panel's image sources:

```go
halogen.NewPanel("admin", policies.ViewPanel).
	ContentSecurityPolicy(halogen.DirectiveImgSrc, "https://media.example.com")
```

## Show thumbnails

On a View page, `NewMediaThumbnailsEntry` shows what the field loads, for a user who sees the field. It takes the pointer that the field takes:

```go
entries.New(entries.NewTextEntry(&m.Title), medialibrary.NewMediaThumbnailsEntry(&m.Photos))
```

In a list, `NewMediaThumbnailsColumn` draws a record's media of a collection, which `Thumbnails` reads for a page with one query. The column is lazy, as Halogen's related columns are, so give it the field's `VisibleFor`:

```go
table.New(
	table.NewTextColumn(&m.Title),
	medialibrary.NewMediaThumbnailsColumn("photos", medialibrary.NewThumbnails(photos).Limit(3)),
)
```

## The Media page

The Media page, at `/admin/media-library`, lists the media of every collection, newest first, with their owner, collection, type, size and conversions. Its filters keep one owner type, one collection or one type, each offering the values that the media have, and the search finds a media by its name or its file's name. Its actions:

- **Download**, which streams the original from its disk.
- **Rename**, which keeps the file's name.
- **Regenerate conversions**, which Spatie's `Regenerate` puts on the queue, for a worker to make. A user runs it three times an hour at most on a media, since the same definitions give the same conversions.
- **Delete**, which asks for a confirmation, then deletes the row, and its files once the deletion commits.

The page reads the `media` table of Spatie's `Media` model. The table keeps no tenant, so in a panel with tenants the page would show one tenant's media to another's staff. Such a panel fails to boot unless the plugin has `AcrossTenants()`, which a host gives a panel whose users who see the page may see every tenant's media:

```go
halogen.NewPanel("platform", policies.ViewPlatform).
	Tenant[models.Team]().
	Plugins(medialibrary.New[models.User]().AcrossTenants())
```

A record's field keeps to its record, whose own scope and policy decide who sees and changes its media, in a panel with tenants or without.

## Roles

The panel lists the Media page's checks among its abilities, by the names that the Rust crate gives them too, so a role that a permissions editor stores holds in both. A grant hook, `Panel.AuthorizeFunc`, answers them before `MediaUser` does:

| Ability | Decides | Unless a hook answers |
|---|---|---|
| `MediaPolicy::view_any` | Opening the Media page | `CanViewMedia` |
| `MediaPolicy::view` | A media in the list | `CanViewMedia` |
| `MediaPolicy::create` | Adding a media, which a record's field does, never the page | Nobody |
| `MediaPolicy::update` | Editing a media, which the page does through **Rename** alone | Nobody |
| `MediaPolicy::delete` | **Delete** | `CanManageMedia` |
| `DownloadMedia::authorize` | **Download** | `CanViewMedia` |
| `RenameMedia::authorize` | **Rename** | `CanManageMedia` |
| `RegenerateConversions::authorize` | **Regenerate conversions** | `CanManageMedia` |

The field and the thumbnails check nothing of their own: a record's media follow the record's policy. A resource of your own whose policy goes by `MediaPolicy`, such as one over Spatie's `Media` model without an `Owner`, stops the boot, since one grant would cover both, so give its policy an `Owner` of its own.

## Settings

| `Plugin` | Does |
|---|---|
| `NavigationGroup(group)` | Files the Media page under the sidebar `group` |
| `NavigationLabel(label)` | Names the page's item, "Media" by default |
| `Cluster(cluster)` | Files the page in the cluster instead of a group |
| `Preview(conversion)` | The conversion that previews each media of the Media page |
| `AcrossTenants()` | Lets the Media page of a panel with tenants list every tenant's media |

Spatie's own settings, such as `MEDIA_DISK`, `MEDIA_MAX_FILE_SIZE` and `MEDIA_QUEUE`, are in its [documentation](https://github.com/spatie/laravel-medialibrary-go/tree/main/docs).

The plugin's elements are served at `/vendor/media-library-panel/`, the same path in Rust and Go, beside Spatie's `media-library`.

## What it leaves out

- An import of the field, which has no file to read in a cell.
- A store or a connection of Spatie's other than its default. The field, the thumbnails and the Media page read the `media` table of Spatie's `Media` model on the default connection, so an application whose `Config.Store` is another, such as `PHPStore`, or that sets `Config.Connection`, has none of its media shown.
- A restore of deleted files.
- Media Library Pro's components, which Spatie's Go package doesn't have.

## Compatibility

| halogen | halogen-media-library |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Development

`dist` and `resources/js` are copies of what `ui` builds. The tests run on SQLite in memory, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/media go test ./...
```

Their meetup has a photos collection on a public disk and a scans collection on a private disk that signs no URL. They save through the panel's upload route and its write path. Their Spatie package makes a conversion of the original's own bytes, so they need no ImageMagick.

The `release` workflow tags the module `go/vX.Y.Z` on the commit of the plugin's tag, and the Go module proxy fetches it from there.

## License

Licensed under the [MIT license](../LICENSE).
