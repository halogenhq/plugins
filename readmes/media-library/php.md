# Halogen Media Library for Laravel PHP

Upload images and files to the records of your [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-medialibrary](https://spatie.be/docs/laravel-medialibrary).

## Install

You need Halogen at the same version.

```shell
composer require halogen/media-library
php artisan vendor:publish --provider="Spatie\MediaLibrary\MediaLibraryServiceProvider" --tag="medialibrary-migrations"
php artisan migrate
```

Add the plugin to the panel, in its provider:

```php
use Halogen\MediaLibrary\MediaLibrary;

return Panel::make('admin')
    ->plugins([MediaLibrary::make()->navigationGroup('Content')]);
```

Say who may open the Media page and change the files there with a policy of Spatie's model. Register it in a service provider:

```php
use Illuminate\Support\Facades\Gate;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

Gate::policy(Media::class, MediaPolicy::class);
```

The page lists the files of every record, so allow only your own staff. Without the policy, nobody can open the page.

## Define a collection

Define the collection in your model, as [Spatie's documentation](https://spatie.be/docs/laravel-medialibrary) shows. The field follows its types, its limit and its disk:

```php
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

class Meetup extends Model implements HasMedia
{
    use InteractsWithMedia;

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('photos')
            ->useDisk('public')
            ->acceptsMimeTypes(['image/jpeg', 'image/png', 'image/webp']);
    }

    public function registerMediaConversions(?Media $media = null): void
    {
        $this->addMediaConversion('thumb')->width(320)->performOnCollections('photos');
    }
}
```

Always name the types that you accept. A collection without them takes any file.

## Add the field

Name the collection once in the resource, and use it in the form:

```php
use Halogen\MediaLibrary\MediaCollection;

private static function photos(): MediaCollection
{
    return MediaCollection::make('photos')->preview('thumb')->maxFiles(12)->reorderable()->imageEditor();
}

public function form(Columns $meetup): Form
{
    return Form::make([
        TextInput::make($meetup->title),
        self::photos()->input($meetup->input('photos'))->label('Photos'),
    ]);
}
```

The field takes every setter of a field. Whoever may edit the record may change its files.

| `MediaCollection` | What it does |
|---|---|
| `preview('thumb')` | Shows this conversion of each file. Until it's made, an image shows its original |
| `maxFiles(12)` | Allows at most this many files |
| `maxSize(2048)` | Allows files of at most this many kilobytes. Spatie's `max_file_size` applies too |
| `reorderable()` | Lets the user change the order |
| `imageEditor()` | Lets the user crop an image |
| `visibility(FileVisibility::Private)` | Serves the files at links that expire, or at permanent URLs |

The model's own `singleFile()` and `onlyKeepLatest()` also limit the field.

A save applies all the changes at once: uploads, names, order, crops and deletions. If the save fails, the uploaded files are removed. A crop changes the conversions and keeps the original, so you can crop again later.

## Show thumbnails

```php
public function table(Columns $meetup): Table
{
    return Table::make([TextColumn::make($meetup->title), self::photos()->column('photo_wall', limit: 3)]);
}

public function infolist(Columns $meetup): Infolist
{
    return Infolist::make([self::photos()->entry('photo_wall')]);
}
```

If the field has a `visibleFor`, give the column and the entry the same one.

## Public and private files

Files on the disk named `public` are public. Files on any other disk are private. `visibility()` changes this for one collection.

- A public file shows at its disk's URL.
- A private file shows at a link that expires after thirty minutes, and only people who can see the record get the link. This works on every disk, also on one that can't sign URLs.

If the files are on another host, such as S3, allow the host as an image source of the panel.

Spatie's `Media` model puts the permanent `original_url` in its JSON. The panel never sends the model. Watch for it in your own code.

## The Media page

The Media page, at `/admin/media-library`, lists the files of every collection, newest first. Each one shows the title of its record, with a link, to a user who may open that record. You can search by name, and filter by the kind of record, collection and type.

| Action | Your policy's method |
|---|---|
| **Download** the original | `view` |
| **Rename** it. The name of the file on the disk stays the same | `update` |
| **Regenerate conversions**, at most three times an hour for each user and file | `update` |
| **Delete** the file | `delete` |

| `MediaLibrary` | What it does |
|---|---|
| `navigationGroup('Content')` | Puts the page in this sidebar group |
| `navigationLabel('Files')` | Names the page in the sidebar, "Media" by default. Your `lang` files translate it |
| `cluster(ContentCluster::class)` | Puts the page in a cluster instead of a group |
| `preview('thumb')` | Chooses the conversion that the page shows |
| `withoutMediaPage()` | Leaves the page out |
| `acrossTenants()` | Allows the page in a panel with tenants |

## Tenants

A record's files follow the record, so the field and the thumbnails are safe in a panel with tenants.

The Media page isn't split by tenant. A panel with tenants doesn't start until you accept this with `acrossTenants()`, or leave the page out with `withoutMediaPage()`. Accept it only where everyone who can open the page may see the files of every tenant.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "No media": "Sin archivos"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- The panel's API and its MCP server can order, rename, crop and delete a record's files. They can't upload one.
- A deleted file can't be restored.
- The components of Media Library Pro aren't included.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/media-library |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
