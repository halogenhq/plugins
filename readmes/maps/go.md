# Halogen Maps for Laravel Go

Put a place on a map in your [Halogen](https://halogenhq.dev) panel: in a form, on a record's page, in a list and in a filter.

> [!IMPORTANT]
> The maps come from [OpenStreetMap's tile server](https://operations.osmfoundation.org/policies/tiles/) unless you name another. It is free, run on donations, and has no guarantee. Its policy asks you to keep the credit on the map visible and to load no more tiles than people look at, and it may block an application at any time. For a commercial or a busy panel, [use another tile server](#use-another-tile-server).
>
> The browser of whoever opens a map asks that server for the pictures. The server sees their IP address, the area on the map and your panel's domain, never the record or its page. The plugin sends nothing anywhere else.

## Install

You need Halogen at the same version.

```shell
go get github.com/halogenhq/halogen-maps/go
```

Add the plugin to the panel, in `admin/panel.go`:

```go
import maps "github.com/halogenhq/halogen-maps/go"

halogen.NewPanel("admin", policies.ViewPanel).
	Resources(Venues()).
	Plugins(maps.New[models.User]())
```

The place is in two columns of the model, one for the latitude and one for the longitude:

```go
table.Double("latitude").Nullable()
table.Double("longitude").Nullable()
```

```go
type Venue struct {
	ID        int64    `json:"id"`
	Name      string   `json:"name"`
	Latitude  *float64 `json:"latitude"`
	Longitude *float64 `json:"longitude"`
}
```

Both have the same type. `*numeric.Decimal` works too. A model whose every record has a place needs no pointers.

## Use a place in a resource

Name the place once, then use it in the form, the table and the record page:

```go
var place = maps.NewCoordinates(func(v *models.Venue) (latitude, longitude **float64) {
	return &v.Latitude, &v.Longitude
}).Center(21.0285, 105.8542)

form.New(form.NewTextInput(&v.Name).Required(), place.Picker(v))
table.New(table.NewTextColumn(&v.Name), place.Column("place"))
entries.New(place.Entry("place"))
```

| Method | What you get |
|---|---|
| `Picker(v)` | A map with the two inputs under it. `v` is what the form's function receives. It takes every setter of a layout, such as `ColumnSpanFull()` |
| `Entry(name)` | A map of the record's place, with the coordinates as a link to a larger map |
| `Column(name)` | The coordinates in a list, as the same link |

| Setter | What it does |
|---|---|
| `Label(label)` | Names the place. "Location", unless set |
| `Center(latitude, longitude)` | Where the picker's map starts while there is no place. The world, unless set |
| `Zoom(zoom)` | From 0, the world, to 19, a building. 13, unless set |
| `Required()` | The form needs a place |
| `Disabled()` | The form shows the place, and nobody changes it there |
| `EditableFor(ability)` | Lets those change the place whom the ability allows, and shows it to everyone else |

### What the inputs take

A latitude is within 90 degrees and a longitude within 180. A form with one of them and not the other gets a validation error. Clear both to take the place away.

A click on the map writes the coordinates with six decimals, which is about ten centimeters.

### Filter by a place

Put the picker in a `NewFormQueryFilter`, whose input has the two numbers:

```go
type Near struct {
	Latitude  *float64 `json:"latitude"`
	Longitude *float64 `json:"longitude"`
	Km        int32    `json:"km"`
}

table.NewFormQueryFilter("near", func(n *Near) *form.Form {
	return form.New(
		maps.NewCoordinates(func(n *Near) (latitude, longitude **float64) { return &n.Latitude, &n.Longitude }).
			Required().
			Picker(n),
		form.NewTextInput(&n.Km).Required().Suffix("km"),
	)
}).QueryFunc(near)
```

The plugin doesn't measure distances. Your query decides what is near.

## Without a mouse or a map

- Tab to the map, then move it with the arrow keys and zoom with `+` and `-`. Enter puts the pin in the middle.
- One finger scrolls the page and two move the map. The mouse wheel zooms once the map has the focus.
- The zoom buttons keep the pin in the middle, so a far place needs no dragging: zoom out, tap it, zoom in.
- When the tiles don't load, the map says so. The inputs go on working.

A map asks for its tiles once it is on the screen. A list never draws one.

## Use another tile server

```go
maps.New[models.User]().Tiles(
	"https://tiles.example.com/{z}/{x}/{y}.png",
	`&copy; <a href="https://example.com">Example Maps</a>`,
)
```

The URL has `https`, one host, and `{z}`, `{x}` and `{y}`. The second argument is the credit that the server asks for, as HTML. Browsers read the URL, so limit a key in it to your domain where the provider offers that.

`Link` changes where an entry and a column open a place:

```go
maps.New[models.User]().Link("https://www.google.com/maps/search/?api=1&query={lat},{lng}")
```

### Content security policy

The plugin adds the tile server's host to the panel's `img-src`. If your web server or a proxy sends a policy of its own, add the host there too:

```
img-src 'self' data: blob: https://tile.openstreetmap.org
```

A map needs nothing else: the scripts and the styles come from the panel.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/go/docs/0.x/localization):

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
