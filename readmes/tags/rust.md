# Halogen Tags for Laravel Rust

Add tags to the records of your [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-tags](https://github.com/spatie/laravel-tags-rust).

## Install

You need Halogen at the same version.

```shell
cargo add halogen-tags
```

Give each model that carries tags a morph alias, and implement `HasTags` for it:

```rust
use halogen_tags::spatie_tags::{HasTags, Tag};

#[model(morph = "meetup")]
pub struct Meetup {
    pub id: i64,
    pub title: String,
}

impl HasTags for Meetup {
    type Tag = Tag;
}
```

Say who may open the Tags pages:

```rust
impl halogen_tags::TagsUser for User {
    fn can_manage_tags(&self) -> bool {
        self.is_editor()
    }
}
```

Add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_tags::{TagsPage, TagsPlugin};

Panel::new(AdminPolicy::view_panel).plugin_with(
    TagsPlugin::default()
        .page(TagsPage::of_type("topic").navigation_label("Topics"))
        .owner::<Meetup>(),
)
```

- `page` adds a page for one type of tags.
- `owner` takes the tags off a record when it's deleted. Name every model that has tags.

Then run `migrate`, which creates the `tags` and `taggables` tables. If your application has these tables already, mark the migration `2026_12_17_000000_create_tags_tables` as run first.

To use another table or column name for the assignments, set `TAGS_TABLE` and `TAGS_MORPH_NAME`, or the tags section in `with_config`.

## Use tags in a resource

A tag belongs to a type, such as `topic`. Name the type once, then use it in the form, the table and the record page:

```rust
use halogen_tags::Tags;

fn topics() -> Tags<Meetup> {
    Tags::of_type("topic")
}

form.components((topics().input("topics").label("Topics"),))
table.columns((topics().column("topic_names"),)).filters((topics().filter::<User>("topics"),))
infolist.components((topics().entry("topic_names"),))
```

`Tags::untyped()` uses the tags that have no type.

| Method | What you get |
|---|---|
| `input(name)` | A [tags input](https://halogenhq.dev/rust/docs/0.x/forms/tags-input) that searches the tags. It takes every setter of one |
| `column(name)` | The tags' names as badges in a list |
| `entry(name)` | The tags' names as badges on the record page |
| `filter::<User>(name)` | A filter that keeps the records with any of the chosen tags. `User` is your panel's user |
| `filter_matching_all::<User>(name)` | A filter that keeps the records with all of them |

### Who can create a tag

Everyone picks from the tags that exist. To let some users type a tag that doesn't exist, name an ability with `new_tags_for`. The save creates the tag in that user's language:

```rust
topics().input("topics").new_tags_for(MeetupPolicy::create_topics)
```

### What the field sends

The value is the list of the tags' names in the user's language, such as `["Rust", "ai"]`.

The field changes the tags of its own type and leaves the others alone. A tag that the user may not create gets a validation error at its place, such as `topics.0`.

### Copy and import

- `ReplicateAction` gives the copy the same tags.
- An import column takes names separated by commas. Each finds a tag of the type by its name or slug, or creates one if the user may.

## The Tags pages

`TagsPage::of_type("topic")` is at `{panel}/topic-tags`. It lists the type's tags with the number of records that have each one. Users whom `can_manage_tags` allows can:

- search the tags in their own language
- rename a tag in each language. Two tags of a type can't share a name
- drag the tags into another order
- delete a tag, which takes it off every record

| Setter | What it does |
|---|---|
| `TagsPage::untyped()` | A page for the tags without a type, at `{panel}/tags` |
| `slug("topics")` | Moves the page to `{panel}/topics` |
| `model_label("topic")`, `plural_model_label("topics")` | Names a tag and the tags, in English |
| `navigation_label("Topics")` | Names the page in your sidebar and in its heading |
| `navigation_group(..)`, `navigation_sort(2)` | Places the page in your sidebar |
| `cluster::<C>()` | Puts the page in your cluster |

## Tenants

Each tenant has its own tags. To share one type between all tenants, name it with `shared_type`. For tags without a type, call `shared_untyped()`.

```rust
TagsPlugin::default()
    .page(TagsPage::of_type("topic"))
    .shared_type("language")
```

The page of a shared type changes the tags of every tenant. If you add one, let `can_manage_tags` allow only your own staff.

In the `tags` table, a tenant's type has the tenant's model and key in it, such as `topic:Publication:3`. Tags without a type are under `Publication:3`. Use these names if your own code reads a tenant's tags.

## Your own tag model

If your tags are in a model of your own, implement `TagsModel` for it beside laravel-tags' `TagModel`, and name it with `tag_model`. The Tags pages then work on that model.

```rust
impl TagsModel for Label {
    fn delete(self) -> impl Future<Output = laravel::Result<()>> + Send {
        Label::delete(self)
    }
}

TagsPlugin::default()
    .tag_model::<Label>()
    .page(TagsPage::of_type("topic"))
```

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

```json
{
    "Rename the tag": "Cambiar el nombre de la etiqueta"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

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

[MIT](LICENSE)
