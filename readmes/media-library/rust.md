# halogen-media-library

Spatie's [laravel-medialibrary](https://github.com/spatie/laravel-medialibrary-rust) in a [Halogen](https://github.com/halogenhq/halogen) panel. A field uploads, orders, renames, crops and deletes the media of one collection of a record. Thumbnails show them on the View page and in a list. A Media page lists the media of every collection.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-media-library
```

Add `--features s3` for a collection on an S3 disk.

Say who sees the Media page and who changes the media there:

```rust
impl halogen_media_library::MediaUser for User {
    fn can_view_media(&self) -> bool {
        self.is_staff()
    }

    fn can_manage_media(&self) -> bool {
        self.is_editor()
    }
}
```

The page lists the media of every record and every tenant, so answer for the application's own staff, never for a tenant's administrators. A panel with tenants takes the plugin with `across_tenants()` alone, as [the Media page](https://github.com/halogenhq/halogen-media-library/blob/main/rust/README.md#the-media-page) says. A grant hook answers before these, as [Roles](https://github.com/halogenhq/halogen-media-library/blob/main/rust/README.md#roles) says.

Then add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_media_library::MediaLibraryPlugin;

Panel::new(AdminPolicy::view_panel)
    .plugin_with(MediaLibraryPlugin::default().navigation_group("Events"))
```

The panel brings Spatie's service provider, with the `media` table's migration, the library and its commands, so your application lists no provider of it. Don't add `spatie_medialibrary::service_provider()` yourself as well. Run `migrate`, and a worker of the `media` queue, which makes the conversions and removes a deleted media's files:

```shell
laravel queue:work --queue=media
```

## Define a collection

A collection is Spatie's `Collection`. Its MIME types and its `single_file` or `only_keep_latest` limit are the field's rules, so they live in one place. Define it once:

```rust
use spatie_medialibrary::{Collection, Conversion};

pub fn photos() -> Collection {
    Collection::new("photos")
        .accepts_mime_types(["image/jpeg", "image/png", "image/webp"])
        .conversion(Conversion::new("thumb").width(320))
}
```

The field hands Spatie the definition whenever it writes, so Spatie checks each file against it, stores it on the collection's disk and queues its conversions. Hand Spatie's library the same definition for what runs outside the field, such as `media-library:regenerate` and the Media page's **Regenerate conversions**:

```rust
.with_services(|app| {
    let mut library = MediaLibrary::from_config(app.config());
    library.register_collection(Meetup::META.morph, photos());
    app.instance(library);
})
```

## Add the field

`MediaUpload::related` takes the field's name, which no column of the model may have, and the collection:

```rust
use halogen_media_library::{MediaCollection, MediaUpload};

form.components((
    TextInput::new(Meetup::title),
    MediaUpload::related(
        "photos",
        MediaCollection::new(photos()).preview("thumb").max_files(12).reorderable().image_editor(),
    )
    .label("Photos"),
))
```

The field has every setter of a field, and the record's policy decides who changes it, as for any field.

| `MediaCollection` | Does |
|---|---|
| `new(collection)` | The collection that Spatie's `Collection` defines |
| `preview(conversion)` | Previews each media with `conversion` once it exists, and with the original before then for an image that the browser draws |
| `max_files(count)` | Holds at most `count` media, kept and new together, below the definition's own limit |
| `max_size(kilobytes)` | Takes files of at most `kilobytes`, which the panel's upload route checks before Spatie's `MEDIA_MAX_FILE_SIZE` |
| `visibility(FileVisibility)` | Serves the media at a permanent URL, or at links that expire |
| `reorderable()` | Lets the user reorder the media |
| `image_editor()` | Lets the user crop an image |

A save keeps the media that the value names, in its order, renames them, applies their crops and deletes the collection's other media. A new file goes through the panel's upload route, named as Spatie names a media, by its file's name without the extension, until the user renames it. The save hands Spatie its contents as a stream, never whole in memory. If the save rolls back, the field removes the files that it wrote.

The field refuses a UUID that isn't one of the record's media of the collection, at its place, as `photos.1`: any UUID on a create, and another record's on an edit. Its check refuses it before the save writes anything, and on a precognitive request too. The save checks the record's media again, since another save may change them in between. The count is of what stays, the kept media and the new files together.

A crop is the media's own manipulation of every conversion, so the original stays whole and the crop can change.

The edit page's version holds each media's UUID, name and crop, in their order. It leaves out the links, which each read signs again, so only another save's change to the media makes a save from the page a conflict.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/rust/docs/0.x/localization), which come before the plugin's:

```json
{
    "No media": "Sin archivos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## Previews and private files

A collection on the disk named `public` is public, and one on any other disk is private, as a `FileUpload`'s files are. `visibility(..)` says otherwise.

- A public media shows at its disk's URL.
- A private media is never served at a permanent URL. Where its disk signs URLs, S3 or a local disk with a mount, each page gets a signed URL. Elsewhere, the plugin's route `/media-library/files/{media}/{conversion?}` streams it, behind a signature that only a page of a reader who may see the media hands out.
- A link lasts thirty minutes, as a private `FileUpload`'s does.
- A conversion shows once it exists. Before then, an image that the browser draws shows its original, and any other file shows its name.

Media on another host, such as S3, needs that host in the panel's image sources:

```rust
Panel::new(AdminPolicy::view_panel)
    .content_security_policy(Directive::ImgSrc, ["https://media.example.com"])
```

## Show thumbnails

On a View page, `MediaThumbnails::entry` shows what the field loads, for a user who sees the field:

```rust
infolist.components((TextEntry::new(Meetup::title), MediaThumbnails::entry("photos")))
```

In a list, `MediaThumbnails::column` draws a record's media of a collection, which `Thumbnails` reads for a page with one query, through Spatie's `get_media_for_owners`. The column is lazy, as Halogen's related columns are, so give it the field's `visible_for`:

```rust
table.columns((
    TextColumn::new(Meetup::title),
    MediaThumbnails::column("thumbnails", Thumbnails::new(MediaCollection::new(photos()).preview("thumb")).limit(3)),
))
```

## The Media page

The Media page, at `/admin/media-library`, lists the media of every collection, newest first, with their owner, collection, type, size and conversions. Its filters keep one owner type, one collection or one type, each offering the values that the media have, and the search finds a media by its name or its file's name. Its actions:

- **Download**, which streams the original from its disk.
- **Rename**, which keeps the file's name.
- **Regenerate conversions**, which a worker of the media queue runs with Spatie's `regenerate`. A user runs it three times an hour at most on a media, since the same definitions give the same conversions.
- **Delete**, which asks for a confirmation, then deletes the row at once and queues the removal of its files.

The page reads Spatie's own `media` table. An application that keeps its media in a model of its own, or in the PHP package's table, has none of them listed.

The table keeps no tenant, so in a panel with tenants the page would show one tenant's media to another's staff. Such a panel fails to boot unless the plugin has `across_tenants()`, which a host gives a panel whose users who see the page may see every tenant's media:

```rust
Panel::new(PlatformPolicy::view_panel)
    .tenant::<Team>()
    .plugin_with(MediaLibraryPlugin::default().across_tenants())
```

A record's field keeps to its record, whose own scope and policy decide who sees and changes its media, in a panel with tenants or without.

## Roles

The panel lists the Media page's checks among its abilities, by the names that the Go module gives them too, so a role that a permissions editor stores holds in both. A grant hook, `Panel::authorize_with`, answers them before `MediaUser` does:

| Ability | Decides | Unless a hook answers |
|---|---|---|
| `MediaPolicy::view_any` | Opening the Media page | `can_view_media` |
| `MediaPolicy::view` | A media in the list | `can_view_media` |
| `MediaPolicy::create` | Adding a media, which a record's field does, never the page | Nobody |
| `MediaPolicy::update` | Editing a media, which the page does through **Rename** alone | Nobody |
| `MediaPolicy::delete` | **Delete** | `can_manage_media` |
| `DownloadMedia::authorize` | **Download** | `can_view_media` |
| `RenameMedia::authorize` | **Rename** | `can_manage_media` |
| `RegenerateConversions::authorize` | **Regenerate conversions** | `can_manage_media` |

The field and the thumbnails check nothing of their own: a record's media follow the record's policy. A policy type of your own named `MediaPolicy` stops the boot, since one grant would cover both, so rename it.

## Settings

| `MediaLibraryPlugin` | Does |
|---|---|
| `navigation_group(group)` | Files the Media page under the sidebar `group` |
| `navigation_label(label)` | Names the page's item, "Media" by default |
| `cluster::<C>()` | Files the page in the cluster `C` instead of a group |
| `preview(conversion)` | The conversion that previews each media of the Media page |
| `across_tenants()` | Lets the Media page of a panel with tenants list every tenant's media |

Spatie's own settings, such as `MEDIA_DISK`, `MEDIA_MAX_FILE_SIZE` and `MEDIA_QUEUE`, are in its [documentation](https://github.com/spatie/laravel-medialibrary-rust/tree/main/docs).

The plugin's elements are served at `/vendor/media-library-panel/`, since Spatie's provider serves its own assets at `/vendor/media-library/`, and a second registration of a namespace replaces the first.

## What it leaves out

- An import of the field, which has no file to read in a cell.
- A restore of deleted files.
- Media Library Pro's components.

## Compatibility

| halogen | halogen-media-library |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Development

`dist` and `resources/js` are copies of what `ui` builds. The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/media cargo test
```

Their meetup has a photos collection on a public disk and a scans collection on a private disk that signs no URL. They save through the panel's upload route and its write path, and use a user of their own, since a model's resource queues its actions' runs with the user.

## License

Licensed under the [MIT license](LICENSE).
