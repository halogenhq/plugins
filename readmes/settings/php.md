# Halogen Settings for Laravel PHP

Edit your application's settings on a page of your [Halogen](https://halogenhq.dev) panel, with Spatie's [laravel-settings](https://github.com/spatie/laravel-settings).

## Install

You need Halogen at the same version.

```shell
composer require halogen/settings
php artisan vendor:publish --provider="Spatie\LaravelSettings\LaravelSettingsServiceProvider" --tag="migrations"
php artisan migrate
```

## Describe a group of settings

Add Halogen's `Input` to your settings class, so that a form can name its properties:

```php
use Halogen\Action\Input;
use Spatie\LaravelSettings\Attributes\ShouldBeEncrypted;
use Spatie\LaravelSettings\Settings;

final class PaymentSettings extends Settings implements Input
{
    public string $provider = 'stripe';

    #[ShouldBeEncrypted]
    public ?string $api_key = null;

    public static function group(): string
    {
        return 'payments';
    }
}
```

## Edit it on a page

```php
use Halogen\Eloquent\Columns;
use Halogen\Form\Form;
use Halogen\Form\TextInput;
use Halogen\Settings\SettingsPage;

/** @extends SettingsPage<PaymentSettings> */
final class PaymentsPage extends SettingsPage
{
    protected string $data = PaymentSettings::class;

    public function ability(): string
    {
        return 'viewPayments';
    }

    public function submitAbility(): string
    {
        return 'managePayments';
    }

    public function form(Columns $settings): Form
    {
        return Form::make([
            TextInput::make($settings->provider)->required(),
            TextInput::make($settings->api_key)->password(),
        ]);
    }
}
```

Add the page to the panel with `pages([PaymentsPage::class])`, and define both abilities in your gate. A user with only the first one can read the form but not save it.

A text field saves an empty string when it's blank. Add `nullable()` to save `null`.

- Two people can save at once. The second one sees what the first saved and chooses which value to keep.
- A property that you [lock](https://github.com/spatie/laravel-settings#locking-properties) refuses a change with an error on its field.
- A save fires laravel-settings' events and refreshes its cache.
- The first save of the page stores a property that has a default and no settings migration.

Keep the settings on your application's default database connection, since the save runs in its transaction.

## Read it in your code

Read the class as laravel-settings documents it:

```php
$provider = app(PaymentSettings::class)->provider;
```

## Keep a secret

Add `#[ShouldBeEncrypted]` to an API key or a password, and give its field `password()`:

- The page never sends it to the browser. A blank input keeps the stored one.
- The activity log records that it changed, without its value.
- A page that would show it in another field fails with an error that names the property.

## Tenants

Without more, a settings class belongs to the whole application, on a panel with tenants too. Open such a page only to your own staff, since a change there applies to every tenant.

To give each tenant its own values, use `PerTenant`, and name the group in `name()` instead of `group()`:

```php
use Halogen\Settings\PerTenant;

final class StoreSettings extends Settings implements Input
{
    use PerTenant;

    public string $theme = 'light';

    protected static function name(): string
    {
        return 'store';
    }
}
```

Give every property a default, which each tenant starts from. A tenant's group is stored as `store-` and its key.

Outside a request of the tenant, such as in a command, run your code for one:

```php
use Halogen\Tenancy\CurrentTenant;

$theme = app(CurrentTenant::class)->run('admin', $store, fn () => app(StoreSettings::class)->theme);
```

Reading or saving the settings without a tenant is an error.

## Languages

The plugin has one text of its own, the error of a locked property, in English and Vietnamese. To change it, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys).

## Limits

- The page's data isn't in the panel's API or in its MCP server.
- In the Redis repository, two saves at the same instant may both pass. The database repository locks the group.
- `settings:clear-cache` doesn't reach the tenants' values. Set a `ttl` in `config/settings.php` if you cache them.

## Compatibility

The plugin has the version of the Halogen that it needs. Its first releases have their own:

| halogen/halogen | halogen/settings |
|---|---|
| 0.7 | 0.3 |

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
