# Halogen Feature Flags for Laravel PHP

See whom each of your [Pennant](https://laravel.com/docs/pennant) features is on for, and turn them on and off, in a [Halogen](https://halogenhq.dev) panel.

## Install

You need Halogen at the same version, and Pennant with its table.

```shell
composer require halogen/feature-flags
php artisan vendor:publish --provider="Laravel\Pennant\PennantServiceProvider"
php artisan migrate
```

Say who may see the flags and who may change them, in a service provider:

```php
use Illuminate\Support\Facades\Gate;

public function boot(): void
{
    Gate::define('viewFeatureFlags', fn (User $user): bool => $user->isStaff());
    Gate::define('manageFeatureFlags', fn (User $user): bool => $user->isAdmin());
}
```

Nobody sees the page until you define them. The flags serve every tenant, so allow only your own staff.

Add the plugin to the panel, in its provider, and name the model that your flags are for:

```php
use App\Models\User;
use Halogen\Eloquent\Columns;
use Halogen\FeatureFlags\FeatureFlags;

return Panel::make('admin')
    ->plugins([
        FeatureFlags::make()->featureScope((new Columns(User::class))->email),
    ]);
```

Your team finds a user by the column that you give, so choose one that they know, such as the email. The panel needs a resource of the model, and offers only the records that the person may view.

## The pages

**Feature flags** lists every flag that your code defines:

| Column | What it shows |
|---|---|
| Flag | Its name |
| For | Whom it can be on for: a model, or the whole application |
| State | On, Off, On for some, Not checked yet, or Other for a flag with values of its own |
| On, Off | How many stored values are on and off |

Open a flag to see each stored value, the newest change first. Looking at a flag never checks it, so it stores nothing.

| Action | What it does |
|---|---|
| Turn on for…, Turn off for… | Stores the value for the one that you pick |
| Turn on, Turn off | On a row, changes one stored value. On a flag for the whole application, changes the flag |
| Turn on for all stored, Turn off for all stored | Changes every stored value of the flag |
| Forget | Removes the stored value, so the flag's rule decides again at the next check |

**Pennant stores a value the first time that it checks a flag for someone.** "All stored" changes those values. Anyone who hasn't been checked yet still gets the flag's rule, so change the rule in your code to turn a flag on for everybody.

## Options

| Setter | What it does |
|---|---|
| `featureScope($column)` | Turns flags on and off for the records of the column's model. Call it once for each model |
| `navigationGroup('Administration')` | Puts the page in this sidebar group instead of Operations |
| `cluster(BackOfficeCluster::class)` | Puts it in your cluster |

If flags are for teams as well as users, name both models:

```php
FeatureFlags::make()
    ->featureScope((new Columns(User::class))->email)
    ->featureScope((new Columns(Team::class))->name)
```

## Roles

If you give abilities to roles with [Halogen Permissions](https://halogenhq.dev/plugins/permissions), these are the plugin's. The gate still has to allow the user too.

| Ability | Allows | Your gate's ability |
|---|---|---|
| `FeatureFlagsPolicy::view_any` | Opening Feature flags | `viewFeatureFlags` |
| `FeatureFlagsPolicy::view` | Opening a flag, with its stored values | `viewFeatureFlags` |
| `FeatureFlagsPolicy::manage` | Turning a flag on or off, and forgetting its values | `manageFeatureFlags` |

If your panel has an [activity log](https://halogenhq.dev/php/docs/0.x/resources/activity-log), it records who changed which flag, for whom, and what it was before.

## Languages

The plugin speaks English and Vietnamese. To add a language or change a wording, put the English text and yours in your application's [language files](https://laravel.com/docs/localization#using-translation-strings-as-keys):

```json
{
    "Feature flags": "Funciones"
}
```

[`lang/vi.json`](lang/vi.json) lists every text. A text without a translation shows in English.

## Limits

- **A flag with other values,** such as the name of a variant, is only shown. Change it in your code.
- **A flag of a class** shows once your application calls `Feature::discover()` or `Feature::define()`.
- **A flag whose rule names no type** takes anyone, so it can be on for each of your models and for the whole application.
- **If you name several models,** the search finds the records of each. Picking one that the flag isn't for is refused.
- **A model with a `featureScopeSerialize` or `toFeatureIdentifier` method** shows the key that it stores, in place of the record's title.
- **A feature with a `before` method** can answer without the stored value. The page shows only what is stored.
- **A store of your own** can't list its values, so the page shows the flags without them. You can still turn a flag on or off. The `array` store keeps its values for one request, so there is nothing to change.

## Help

Ask in [Discussions](https://github.com/halogenhq/halogen/discussions) or report a bug in [Issues](https://github.com/halogenhq/halogen/issues). Report a vulnerability [privately](https://github.com/halogenhq/halogen/security/advisories/new).

## License

[MIT](../LICENSE)
