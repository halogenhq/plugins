# Halogen Maps for Laravel Rust

Put a place on a map in your [Halogen](https://halogenhq.dev) panel: in a form, on a record's page, in a list and in a filter.

> [!IMPORTANT]
> The maps come from [OpenStreetMap's tile server](https://operations.osmfoundation.org/policies/tiles/) unless you name another. It is free, run on donations, and has no guarantee. Its policy asks you to keep the credit on the map visible and to load no more tiles than people look at, and it may block an application at any time. For a commercial or a busy panel, [use another tile server](#use-another-tile-server).
>
> The browser of whoever opens a map asks that server for the pictures. The server sees their IP address, the area on the map and your panel's domain, never the record or its page. The plugin sends nothing anywhere else.

## Install

You need Halogen at the same version.

```shell
cargo add halogen-maps
```

Add the plugin to the panel, in `src/admin/mod.rs`:

```rust
use halogen_maps::Maps;

Panel::new(AdminPolicy::view_panel)
    .resource::<VenueResource>()
    .plugin::<Maps>()
```

The place is in two columns of the model, one for the latitude and one for the longitude:

```rust
table.double("latitude").nullable();
table.double("longitude").nullable();
```

```rust
#[model]
pub struct Venue {
    pub id: i64,
    pub name: String,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
}
```

Both have the same type. `Option<Decimal>` works too. A model whose every record has a place needs no `Option`.

## Use a place in a resource

Name the two columns in the form, the table and the record page:

```rust
use halogen_maps::Coordinates;

#[halogen::resource(model = Venue, policy = VenuePolicy)]
impl halogen::ResourceHooks for VenueResource {
    fn form(form: Form<Venue>) -> Form<Venue> {
        form.components((
            TextInput::new(Venue::name).required(),
            Coordinates::new(Venue::latitude, Venue::longitude).center(21.0285, 105.8542).picker(),
        ))
    }

    fn table(table: Table<Venue>) -> Table<Venue> {
        table.columns((
            TextColumn::new(Venue::name),
            Coordinates::new(Venue::latitude, Venue::longitude).column("place"),
        ))
    }

    fn infolist(infolist: Infolist<Venue>) -> Infolist<Venue> {
        infolist.components([Coordinates::new(Venue::latitude, Venue::longitude).entry("place")])
    }
}
```

Halogen saves the columns that `form()` itself names, so keep them there and out of a function that it calls.

| Method | What you get |
|---|---|
| `picker()` | A map with the two inputs under it. It takes every setter of a layout, such as `column_span_full()` |
| `entry(name)` | A map of the record's place, with the coordinates as a link to a larger map |
| `column(name)` | The coordinates in a list, as the same link |

| Setter | What it does |
|---|---|
| `label(label)` | Names the place. "Location", unless set |
| `center(latitude, longitude)` | Where the picker's map starts while there is no place. The world, unless set |
| `zoom(zoom)` | From 0, the world, to 19, a building. 13, unless set |
| `required()` | The form needs a place |
| `disabled()` | The form shows the place, and nobody changes it there |
| `editable_for(ability)` | Lets those change the place whom the ability of the policy allows, and shows it to everyone else |

The entry and the column read the place from the record as it serializes. A column that the model hides from JSON gives no place.

### What the inputs take

A latitude is within 90 degrees and a longitude within 180. A form with one of them and not the other gets a validation error. Clear both to take the place away.

A click on the map writes the coordinates with six decimals, which is about ten centimeters.

### Filter by a place

Put the picker in a `QueryFilter`, whose input has the two numbers:

```rust
#[derive(halogen::Input, Serialize, Deserialize)]
pub struct Near {
    pub latitude: f64,
    pub longitude: f64,
    pub km: i32,
}

QueryFilter::new("near")
    .schema(|form: Form<Near>| {
        form.components((
            Coordinates::new(Near::latitude, Near::longitude).required().picker(),
            TextInput::new(Near::km).required().suffix("km"),
        ))
    })
    .query_with(near)
```

The plugin doesn't measure distances. Your query decides what is near.

## Without a mouse or a map

- Tab to the map, then move it with the arrow keys and zoom with `+` and `-`. Enter puts the pin in the middle.
- One finger scrolls the page and two move the map. The mouse wheel zooms once the map has the focus.
- The zoom buttons keep the pin in the middle, so a far place needs no dragging: zoom out, tap it, zoom in.
- When the tiles don't load, the map says so. The inputs go on working.

A map asks for its tiles once it is on the screen. A list never draws one.

## Use another tile server

```rust
Panel::new(AdminPolicy::view_panel).plugin_with(Maps::default().tiles(
    "https://tiles.example.com/{z}/{x}/{y}.png",
    r#"&copy; <a href="https://example.com">Example Maps</a>"#,
))
```

The URL has `https`, one host, and `{z}`, `{x}` and `{y}`. The second argument is the credit that the server asks for, as HTML. Browsers read the URL, so limit a key in it to your domain where the provider offers that.

`link` changes where an entry and a column open a place:

```rust
Maps::default().link("https://www.google.com/maps/search/?api=1&query={lat},{lng}")
```

### Content security policy

The plugin adds the tile server's host to the panel's `img-src`. If your web server or a proxy sends a policy of its own, add the host there too:

```
img-src 'self' data: blob: https://tile.openstreetmap.org
```

A map needs nothing else: the scripts and the styles come from the panel.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/rust/docs/0.x/localization):

```json
{
    "No location": "Sin ubicación"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- One pin for each place. There are no lines or areas.
- The map doesn't search for an address, and it doesn't ask where the user is.

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE). The maps are drawn by [Leaflet](https://leafletjs.com), whose BSD-2-Clause license is in [`dist/licenses.md`](dist/licenses.md).
