# Halogen Tags for Laravel Go

Add tags to the records of your [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-tags](https://github.com/spatie/laravel-tags-go).

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-tags/go
```

Say who may open the Tags pages:

```go
func (u User) CanManageTags() bool { return u.IsEditor() }
```

Add the plugin to the panel, in `admin/panel.go`:

```go
import tags "github.com/halogenhq/halogen-tags/go"

halogen.NewPanel("admin", policies.ViewPanel).Plugins(
	tags.New[models.User]().Page(tags.NewPage("topic").NavigationLabel("Topics")).Owner[models.Meetup](),
)
```

- `Page` adds a page for one type of tags.
- `Owner` takes the tags off a record when it's deleted. Name every model that has tags.

Then run `migrate`, which creates the `tags` and `taggables` tables. The plugin installs laravel-tags, so don't add that package to your application yourself.

To use another table or column name for the assignments, set `TAGS_TABLE` and `TAGS_MORPH_NAME` in the environment. Setting them in code doesn't reach the plugin.

## Use tags in a resource

A tag belongs to a type, such as `topic`. Add a field tagged `db:"-"` to your model, name the type once, then use it in the form, the table and the record page:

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

`tags.Untyped` uses the tags that have no type.

| Method | What you get |
|---|---|
| `Input(&m.Topics)` | A field that searches the tags and picks them. It takes every setter of a field |
| `Column(name)` | The tags' names as badges in a list |
| `Entry(name)` | The tags' names as badges on the record page |
| `Filter[models.User](name)` | A filter that keeps the records with any of the chosen tags. `models.User` is your panel's user |
| `FilterMatchingAll[models.User](name)` | A filter that keeps the records with all of them |

### Who can create a tag

Without `CreatesTagsFor`, everyone picks from the tags that exist. With it, a user who has the ability can also type a tag that doesn't exist, and the save creates it in that user's language.

### What the field sends

The value is a list, such as `[{ "id": 3, "name": "Rust" }]`. A tag to create has no `id`: `{ "name": "ai" }`.

The field changes the tags of its own type and leaves the others alone. A tag of another type, or one that the user may not create, gets a validation error at its place, such as `topics.0`.

### Copy and import

- `ReplicateAction` gives the copy the same tags.
- An import column takes names separated by commas. Each finds a tag of the type by its name or slug, or creates one if the user may.

## The Tags pages

`tags.NewPage("topic")` is at `{panel}/topic-tags`. It lists the type's tags with the number of records that have each one. Users whom `CanManageTags` allows can:

- search the tags in their own language
- rename a tag in each language. Two tags of a type can't share a name
- drag the tags into another order
- delete a tag, which takes it off every record

| Setter | What it does |
|---|---|
| `tags.NewUntypedPage()` | A page for the tags without a type, at `{panel}/tags` |
| `Slug("topics")` | Moves the page to `{panel}/topics` |
| `ModelLabel("topic")`, `PluralModelLabel("topics")` | Names a tag and the tags, in English |
| `NavigationLabel("Topics")` | Names the page in your sidebar and in its heading |
| `NavigationGroup(..)`, `NavigationSort(2)` | Places the page in your sidebar |
| `Cluster(cluster)` | Puts the page in your cluster |

## Tenants

Each tenant has its own tags. To share one type between all tenants, name it with `SharedType`. For tags without a type, call `SharedUntyped()`.

```go
tags.New[models.User]().Page(tags.NewPage("topic")).SharedType("language")
```

The page of a shared type changes the tags of every tenant. If you add one, let `CanManageTags` allow only your own staff.

In the `tags` table, a tenant's type has the tenant's model and key in it, such as `topic:Publication:3`. Tags without a type are under `Publication:3`. Use these names if your own code reads a tenant's tags.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

```json
{
    "Rename the tag": "Cambiar el nombre de la etiqueta"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- A model needs an integer key to have tags. The panel doesn't start with any other key.
- Two tags can't be merged into one.
- Two users who create the same tag at the same moment may make it twice.
- A record deleted by a query, without its model event, keeps its rows in `taggables`.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen | halogen-tags |
|---|---|
| 0.7 | 0.3 |
| 0.6 | 0.2 |
| 0.5 | 0.1 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
