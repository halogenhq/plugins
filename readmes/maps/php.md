# Halogen Maps for Laravel PHP

Put a place on a map in your [Halogen](https://halogenhq.dev) panel: in a form, on a record's page, in a list and in a filter.

> [!IMPORTANT]
> The maps come from [OpenStreetMap's tile server](https://operations.osmfoundation.org/policies/tiles/) unless you name another. It is free, run on donations, and has no guarantee. Its policy asks you to keep the credit on the map visible and to load no more tiles than people look at, and it may block an application at any time. For a commercial or a busy panel, [use another tile server](#use-another-tile-server).
>
> The browser of whoever opens a map asks that server for the pictures. The server sees their IP address, the area on the map and your panel's domain, never the record or its page. The plugin sends nothing anywhere else.

## Install

You need Halogen at the same version.

```shell
composer require halogen/maps
```

Add the plugin to the panel, in its provider:

```php
use Halogen\Maps\Maps;

return Panel::make('admin')
    ->resources([VenueResource::class])
    ->plugins([Maps::make()]);
```

The place is in two columns of the model, one for the latitude and one for the longitude:

```php
$table->double('latitude')->nullable();
$table->double('longitude')->nullable();
```

Cast both to `float`. A `decimal` cast works too.

## Use a place in a resource

Name the place once, then use it in the form, the table and the record page:

```php
use Halogen\Maps\Coordinates;

/** @param Columns<Venue> $venue */
private static function place(Columns $venue): Coordinates
{
    return Coordinates::make($venue->latitude, $venue->longitude)->center(21.0285, 105.8542);
}

public function form(Columns $venue): Form
{
    return Form::make([
        TextInput::make($venue->name)->required(),
        self::place($venue)->picker(),
    ]);
}

public function table(Columns $venue): Table
{
    return Table::make([TextColumn::make($venue->name), self::place($venue)->column('place')]);
}

public function infolist(Columns $venue): Infolist
{
    return Infolist::make([self::place($venue)->entry('place')]);
}
```

| Method | What you get |
|---|---|
| `picker()` | A map with the two inputs under it. It takes every setter of a layout, such as `columnSpanFull()` |
| `entry($name)` | A map of the record's place, with the coordinates as a link to a larger map |
| `column($name)` | The coordinates in a list, as the same link |

| Setter | What it does |
|---|---|
| `label($label)` | Names the place. "Location", unless set |
| `center($latitude, $longitude)` | Where the picker's map starts while there is no place. The world, unless set |
| `zoom($zoom)` | From 0, the world, to 19, a building. 13, unless set |
| `required()` | The form needs a place |
| `disabled()` | The form shows the place, and nobody changes it there |
| `editableFor($ability)` | Lets those change the place whom the ability of the policy allows, and shows it to everyone else |

### What the inputs take

A latitude is within 90 degrees and a longitude within 180. A form with one of them and not the other gets a validation error. Clear both to take the place away.

A click on the map writes the coordinates with six decimals, which is about ten centimeters.

### Filter by a place

Put the picker in a `FormFilter`, whose input has the two numbers:

```php
final readonly class Near implements Input
{
    public function __construct(public float $latitude, public float $longitude, public int $km) {}
}

FormFilter::make('near', Near::class, fn (Columns $near): array => [
    Coordinates::make($near->latitude, $near->longitude)->required()->picker(),
    TextInput::make($near->km)->required()->suffix('km'),
])->queryUsing(self::near(...))
```

The plugin doesn't measure distances. Your query decides what is near.

## Without a mouse or a map

- Tab to the map, then move it with the arrow keys and zoom with `+` and `-`. Enter puts the pin in the middle.
- One finger scrolls the page and two move the map. The mouse wheel zooms once the map has the focus.
- The zoom buttons keep the pin in the middle, so a far place needs no dragging: zoom out, tap it, zoom in.
- When the tiles don't load, the map says so. The inputs go on working.

A map asks for its tiles once it is on the screen. A list never draws one.

## Use another tile server

```php
Maps::make()->tiles(
    'https://tiles.example.com/{z}/{x}/{y}.png',
    '&copy; <a href="https://example.com">Example Maps</a>',
)
```

The URL has `https`, one host, and `{z}`, `{x}` and `{y}`. The second argument is the credit that the server asks for, as HTML. Browsers read the URL, so limit a key in it to your domain where the provider offers that.

`link()` changes where an entry and a column open a place:

```php
Maps::make()->link('https://www.google.com/maps/search/?api=1&query={lat},{lng}')
```

### Content security policy

The plugin adds the tile server's host to the panel's `img-src`. If your web server or a proxy sends a policy of its own, add the host there too:

```
img-src 'self' data: blob: https://tile.openstreetmap.org
```

A map needs nothing else: the scripts and the styles come from the panel.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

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
