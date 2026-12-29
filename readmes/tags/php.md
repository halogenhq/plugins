# Halogen Tags for Laravel PHP

Add tags to the records of your [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-tags](https://spatie.be/docs/laravel-tags).

## Install

You need Halogen at the same version.

```shell
composer require halogen/tags
php artisan vendor:publish --provider="Spatie\Tags\TagsServiceProvider" --tag="tags-migrations"
php artisan migrate
```

Add Spatie's `HasTags` trait to each model that carries tags:

```php
use Spatie\Tags\HasTags;

class Meetup extends Model
{
    use HasTags;
}
```

Write a page for each type of tags:

```php
use Halogen\Tags\TagResource;

final class TopicResource extends TagResource
{
    protected ?string $type = 'topic';
}
```

Add the page and the plugin to the panel, in its provider:

```php
use Halogen\Tags\TagsPlugin;

return Panel::make('admin')
    ->resources([MeetupResource::class, TopicResource::class])
    ->plugins([TagsPlugin::make()]);
```

Say who may open the page and change the tags with a policy of the tag's model. Register it in a service provider:

```php
use Illuminate\Support\Facades\Gate;
use Spatie\Tags\Tag;

Gate::policy(Tag::class, TagPolicy::class);
```

Without the policy, nobody can open the page.

## Use tags in a resource

A tag belongs to a type, such as `topic`. Name the type once, then use it in the form, the table and the record page:

```php
use Halogen\Tags\Tags;

private static function topics(): Tags
{
    return Tags::ofType('topic');
}

public function form(Columns $meetup): Form
{
    return Form::make([
        TextInput::make($meetup->title),
        self::topics()->input($meetup->input('topics'))->label('Topics'),
    ]);
}

public function table(Columns $meetup): Table
{
    return Table::make([TextColumn::make($meetup->title), self::topics()->column('topic_names')])
        ->filters([self::topics()->filter('topics')]);
}

public function infolist(Columns $meetup): Infolist
{
    return Infolist::make([self::topics()->entry('topic_names')]);
}
```

`Tags::untyped()` uses the tags that have no type.

| Method | What you get |
|---|---|
| `input($column)` | A [tags input](https://halogenhq.dev/php/docs/0.x/forms/tags-input) that searches the tags. It takes every setter of one |
| `column($name)` | The tags' names as badges in a list |
| `entry($name)` | The tags' names as badges on the record page |
| `filter($name)` | A filter that keeps the records with any of the chosen tags |
| `filterMatchingAll($name)` | A filter that keeps the records with all of them |

### Who can create a tag

Everyone picks from the tags that exist. To let some users type a tag that doesn't exist, name an ability of the tag's policy with `newTagsFor`. The save creates the tag in that user's language:

```php
self::topics()->input($meetup->input('topics'))->newTagsFor('create', Tag::class)
```

### What the field sends

The value is the list of the tags' names in the user's language, such as `['PHP', 'ai']`.

The field changes the tags of its own type and leaves the others alone. A tag that the user may not create gets a validation error at its place, such as `topics.0`.

### Copy and import

- `ReplicateAction` gives the copy the same tags.
- `ImportColumn::make($meetup->input('topics'))` takes names separated by commas.

## The Tags pages

A `TagResource` is a resource like your others. `TopicResource` is at `/admin/topics` and lists the type's tags with the number of records that have each one. Users whom the policy allows can:

- search the tags in their own language
- rename a tag in each language. Two tags of a type can't share a name
- drag the tags into another order
- delete a tag, which takes it off every record

Override `navigationLabel()`, `navigationGroup()`, `navigationSort()` or `cluster()` to place the page, as in any resource.

## Tenants

Each tenant has its own tags. To share a type between all tenants, name it with `sharedTypes`. For tags without a type, call `sharedUntyped()`.

```php
TagsPlugin::make()->sharedTypes('language')
```

The page of a shared type changes the tags of every tenant. If you add one, let the policy allow only your own staff.

In the `tags` table, a tenant's type has the tenant's morph class and key in it, such as `topic:publication:3`. Set a morph map before you store the first tag. Without one, the type changes when you rename the class.

## Your own tag model

Name your model in `config/tags.php`. The plugin reads it, and its own policy, wherever it uses a tag.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "Rename the tag": "Cambiar el nombre de la etiqueta"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- Two tags can't be merged into one.
- A tag needs an integer key, as in Spatie's migration. The panel doesn't start with another.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/tags |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
