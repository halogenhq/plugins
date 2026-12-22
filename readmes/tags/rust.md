# halogen-tags

Spatie's tags in a [Halogen](https://github.com/halogenhq/halogen) panel, over [laravel-tags](https://github.com/spatie/laravel-tags-rust). A field writes the tags of one type of a record, a column, an entry and a filter read them, and a page of each type lists its tags. The [repository's README](https://github.com/halogenhq/halogen-tags#readme) says what it does differently from Filament's plugin, how it keeps tenants apart and where Rust and Go differ.

## Installation

The crate requires Halogen 0.6 on Laravel 0.5:

```shell
cargo add halogen-tags
```

A model that carries tags has a morph alias and implements laravel-tags' `HasTags`, which the crate re-exports:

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

Say who manages the tags on their pages:

```rust
impl halogen_tags::TagsUser for User {
    fn can_manage_tags(&self) -> bool {
        self.is_editor()
    }
}
```

Then add the plugin to the panel, in `src/admin/mod.rs`, with a page for each type and each model whose tags a field writes:

```rust
use halogen_tags::{TagsPage, TagsPlugin};

Panel::new(AdminPolicy::view_panel).plugin_with(
    TagsPlugin::default()
        .page(TagsPage::of_type("topic").plural_model_label("Topics"))
        .owner::<Meetup>(),
)
```

The plugin brings laravel-tags' service provider, its `tags` and `taggables` tables and an index of the tags' order, which the Tags pages sort by, and `migrate` runs them with yours. An application that has the tables already marks the migration `2026_12_17_000000_create_tags_tables` as run. The plugin reads the assignments' table from laravel-tags' `Config`, so set `TAGS_TABLE` and `TAGS_MORPH_NAME`, or the section in `with_config`, once for both.

## A type of tags

`Tags` names one type of a model's tags, or the untyped ones with `Tags::untyped()`:

```rust
use halogen_tags::Tags;

fn topics() -> Tags<Meetup> {
    Tags::of_type("topic").creates_tags_for(MeetupPolicy::create_topics)
}

form.components((topics().input("topics").label("Topics"),))
table.columns((topics().column("topic_names"),)).filters((topics().filter::<User>("topics"),))
infolist.components((topics().entry("topic_names"),))
```

- `input(name)` is a field with every setter of a field. Its value is `[{ "id": 3, "name": "Rust" }]`, and a new tag is `{ "name": "ai" }`, which a save creates in the saving user's locale for a user whom `creates_tags_for` allows. It refuses a tag of another type, and a new tag from anyone else, at the tag's place, `topics.0`, as the user types and on save.
- The field searches its type's tags in the reader's locale, and writes its type alone through laravel-tags' `sync_with_type`.
- `column(name)` and `entry(name)` show the names of the type's tags as badges, read for a page's records at once.
- A `ReplicateAction` gives the copy the source's tags, and an import column takes a cell of names separated by commas, each the type's tag of that name or slug, or a new one.

## The filter

`filter::<User>(name)` keeps the records with any of the chosen tags, through laravel-tags' `with_any_tags`, and `filter_matching_all::<User>(name)` those with every one of them, through `with_all_tags`. `User` is the panel's user. A filter offers the type's tags as the user types, and a tag of another type in the URL filters by nothing.

## The Tags pages

`TagsPage::of_type("topic")` lists the type's tags at `{panel}/topic-tags`, named "topic tags", with how many records carry each, in the order that laravel-tags keeps, which a drag changes. A search finds a tag by its name in the reader's locale. **Rename** names a tag in each language, and refuses a name that another tag of the type has in that language. **Delete** removes a tag, and laravel-tags' foreign key takes it off every record. The users whom `TagsUser::can_manage_tags` lets open the page, and nobody else.

| Setter | What it does |
|---|---|
| `TagsPage::untyped()` | The page of the untyped tags, at `{panel}/tags` |
| `slug("topics")` | Serves the page at `{panel}/topics` |
| `model_label(..)`, `plural_model_label(..)` | Names a tag and the tags, in English |
| `navigation_group(..)`, `navigation_sort(2)` | Files the page in your sidebar group, at its place |
| `cluster::<C>()` | Files it in your cluster instead |

## Tenants

Under a tenant, each type is the tenant's own, stored as `topic:Publication:3` from `halogen::tenancy::id()`, and the untyped tags under `Publication:3`. `shared_type("language")` keeps one set of a type's tags for every tenant, and `shared_untyped()` the untyped ones:

```rust
TagsPlugin::default()
    .page(TagsPage::of_type("topic"))
    .shared_type("language")
```

## A deleted owner

`owner::<Meetup>()` registers laravel-tags' listener of `Meetup`'s `Deleted` event, which takes a deleted meetup's tags off it. Name each model whose tags a field writes. A delete of a query bypasses it, as it does every model event.

## Your own tag model

An application that keeps its tags in a model of its own, as laravel-tags' custom models do, implements `TagsModel` for it beside laravel-tags' `TagModel`, with the model's own `delete`, and names it with `tag_model`. The Tags pages then list, rename, order and delete its tags:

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

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and your translation in your application's [language files](https://laravel.com/rust/docs/0.x/localization), which come before the plugin's:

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
cd rust
cargo clippy --all-targets --features database-sqlite -- -D warnings
cargo test
DATABASE_URL=postgres://127.0.0.1/tags cargo test
```

`dist`, `lang` and `resources/js` are what `ui/` builds, so change them there.

## License

Licensed under the [MIT license](LICENSE).
