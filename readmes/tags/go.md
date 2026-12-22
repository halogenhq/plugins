# halogen-tags

Spatie's tags in a [Halogen](https://github.com/halogenhq/halogen) panel, over [laravel-tags for Go](https://github.com/spatie/laravel-tags-go). A field writes the tags of one type of a record, a column, an entry and a filter read them, and a page of each type lists its tags. The [repository's README](../README.md) says what it does differently from Filament's plugin, how it keeps tenants apart and where Rust and Go differ.

## Installation

The module requires Halogen 0.6 on Laravel 0.5:

```shell
go get github.com/halogenhq/halogen-tags/go
```

Say who manages the tags on their pages:

```go
func (u User) CanManageTags() bool { return u.IsEditor() }
```

Then add the plugin to the panel, in `admin/panel.go`, with a page for each type and each model whose tags a field writes:

```go
import tags "github.com/halogenhq/halogen-tags/go"

halogen.NewPanel("admin", policies.ViewPanel).Plugins(
	tags.New[models.User]().Page(tags.NewPage("topic").PluralModelLabel("Topics")).Owner[models.Meetup](),
)
```

The plugin installs laravel-tags with its `tags` and `taggables` migrations, and adds an index of the tags' order, which the Tags pages sort by. `migrate` runs them with yours, so your application doesn't list the package. It reads the assignments' table and its owner columns from `TAGS_TABLE` and `TAGS_MORPH_NAME` in the process's environment, as laravel-tags does, since laravel-tags exports no configuration that the plugin could read: set them there rather than in code.

## A type of tags

A model keeps its tags in a field tagged `db:"-"`, and `Tags` names one type of them, or the untyped ones with `tags.Untyped`:

```go
type Meetup struct {
	ID     int64         `json:"id"`
	Title  string        `json:"title"`
	Topics []tags.Choice `json:"topics" db:"-"`
}

topics := tags.OfType[models.Meetup]("topic").CreatesTagsFor(policies.CreateTopics)
form.New(topics.Input(&m.Topics).Label("Topics"))
table.New(topics.Column("topic_names")).Filters(topics.Filter[models.User]("topics"))
entries.New(topics.Entry("topic_names"))
```

- `Input` is a field with every setter of a field. Its value is `[{ "id": 3, "name": "Rust" }]`, and a new tag is `{ "name": "ai" }`, which a save creates in the saving user's locale for a user whom `CreatesTagsFor` allows. It refuses a tag of another type, and a new tag from anyone else, at the tag's place, `topics.0`, as the user types and on save.
- The field searches its type's tags in the reader's locale, and writes its type alone through laravel-tags' `SyncWithType`.
- `Column` and `Entry` show the names of the type's tags as badges, read for a page's records at once.
- A `ReplicateAction` gives the copy the source's tags, and an import column takes a cell of names separated by commas, each the type's tag of that name or slug, or a new one.
- The panel refuses to boot a field of a model whose key isn't an integer, which laravel-tags' `taggables` can't hold.

## The filter

`Filter[models.User](name)` keeps the records with any of the chosen tags, and `FilterMatchingAll[models.User](name)` those with every one of them, over the assignments that laravel-tags' `SQLPivots` selects. A filter offers the type's tags as the user types, and a tag of another type in the URL filters by nothing.

## The Tags pages

`tags.NewPage("topic")` lists the type's tags at `{panel}/topic-tags`, named "topic tags", with how many records carry each, in the order that laravel-tags keeps, which a drag changes. A search finds a tag by its name in the reader's locale. **Rename** names a tag in each language, and refuses a name that another tag of the type has in that language. **Delete** removes a tag, and laravel-tags' foreign key takes it off every record. The users whom `CanManageTags` lets open the page, and nobody else.

| Setter | What it does |
|---|---|
| `tags.NewUntypedPage()` | The page of the untyped tags, at `{panel}/tags` |
| `Slug("topics")` | Serves the page at `{panel}/topics` |
| `ModelLabel(..)`, `PluralModelLabel(..)` | Names a tag and the tags, in English |
| `NavigationGroup(..)`, `NavigationSort(2)` | Files the page in your sidebar group, at its place |
| `Cluster(cluster)` | Files it in your cluster instead |

## Tenants

Under a tenant, each type is the tenant's own, stored as `topic:Publication:3` from `tenancy.ID`, and the untyped tags under `Publication:3`. `SharedType("language")` keeps one set of a type's tags for every tenant, and `SharedUntyped()` the untyped ones:

```go
tags.New[models.User]().Page(tags.NewPage("topic")).SharedType("language")
```

## A deleted owner

`Owner[models.Meetup]()` listens to `model.Deleted[models.Meetup]` in the delete's transaction and takes the meetup's tags off it with laravel-tags' `DetachAll`. Name each model whose tags a field writes. A delete of a query bypasses it, as it does every model event.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/go/docs/0.x/localization), which come before the plugin's:

```json
{
    "Rename the tag": "Cambiar el nombre de la etiqueta"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. One without a translation shows in English.

## Compatibility

| halogen | halogen-tags |
|---|---|
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Development

The tests run on SQLite, or on the database that `DATABASE_URL` names:

```shell
cd go
go vet ./...
go test ./...
DATABASE_URL=postgres://127.0.0.1/tags go test ./...
```

`dist`, `lang` and `resources/js` are what `ui/` builds, so change them there.

## License

Licensed under the [MIT license](../LICENSE).
