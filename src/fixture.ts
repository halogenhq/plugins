import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import semver from 'semver';

import { goParts, LARAVEL, phpParts, RENDERERS, renderersOn, rustParts, type Target } from './compatibility.ts';
import { idsOf } from './names.ts';
import { HALOGEN } from './packages.ts';

export type Fixture = Map<string, string>;

// `laravel` is one release, which Halogen's requirement allows.
export function rustFixture(target: Target, halogen: string, laravel: string, directory: string | undefined): Fixture {
    const renderers = renderersOn(target.renderers, halogen);
    const drivers = target.mode === 'plugin' ? ['sqlite', 'postgres', 'mysql'] : ['sqlite'];
    const files: Fixture = new Map([
        ['lib.rs', ''],
        [
            'Cargo.toml',
            render('rust/Cargo.toml', {
                halogen,
                // The test kit checks the contract without a feature from 0.8.0 on.
                features: semver.lt(halogen, '0.8.0') ? ', features = ["contract-checks"]' : '',
                laravel,
                drivers: drivers.map((driver) => `"database-${driver}"`).join(', '),
                renderers: renderers.map((id) => `${RENDERERS[id].rust.crate} = "=${halogen}"`).join('\n'),
                package: target.name,
                source: directory ? `{ path = ${JSON.stringify(directory)} }` : `"=${target.version}"`,
            }),
        ],
    ]);
    const { type: plugin, user } = rustParts(target.plugin);
    for (const id of renderers) {
        const { type: renderer } = RENDERERS[id].rust;
        if (target.mode === 'theme') {
            files.set(`tests/${id}.rs`, render('rust/theme.rs', { plugin, renderer }));
            continue;
        }
        if (target.mode === 'icon-set') {
            files.set(`tests/${id}.rs`, render('rust/icon_set.rs', { plugin, renderer }));
            continue;
        }
        // The test kit's user, unless the plugin brings its own, whose `Default` signs in.
        const signed = user
            ? { user, user_value: `<${user} as Default>::default()` }
            : { user: 'halogen::testing::FixtureUser', user_value: 'halogen::testing::FixtureUser::new(1, "Ada")' };
        const notifications = hasFixtureNotifications('rust', halogen)
            ? '\n        .database_notifications::<halogen::testing::FixtureNotification>()'
            : '';
        files.set(
            `tests/${id}.rs`,
            render('rust/conformance.rs', { plugin, renderer, ...signed, notifications, id: target.id }),
        );
    }
    return files;
}

export function goFixture(target: Target, halogen: string, laravel: string, directory: string | undefined): Fixture {
    const { constructor, user } = goParts(target.plugin);
    const renderers = renderersOn(target.renderers, halogen);
    const major = /\/v(\d+)$/.exec(target.name)?.[1] ?? '0';
    const files: Fixture = new Map([
        [
            'go.mod',
            render('go/go.mod', {
                halogen: versionOf(halogen),
                laravel: versionOf(laravel),
                package: target.name,
                // A replaced module's version is any that its path's major allows.
                version: directory ? `v${major}.0.0` : versionOf(target.version ?? ''),
                replace: directory ? `\nreplace ${target.name} => ${directory}` : '',
            }),
        ],
    ]);
    const notifications = hasFixtureNotifications('go', halogen);
    for (const id of renderers) {
        const { path, value } = RENDERERS[id].go;
        const shared = { renderer_import: path, renderer: value, package: target.name, constructor };
        if (target.mode === 'theme') {
            files.set(`${id}/theme_test.go`, render('go/theme_test.go', shared));
            continue;
        }
        if (target.mode === 'icon-set') {
            files.set(`${id}/icon_set_test.go`, render('go/icon_set_test.go', { ...shared, user: USER }));
            continue;
        }
        files.set(
            `${id}/conformance_test.go`,
            render('go/conformance_test.go', {
                ...shared,
                // The fixture imports the package under a name that none of its own has.
                user: user ? `type user = checked.${user}` : USER,
                notifications: notifications ? '\n\t\tDatabaseNotifications(halogentest.FixtureNotifications()).' : '',
                migrations: notifications ? '\n\t\tMigrations: halogentest.FixtureMigrations,' : '',
                id: target.id,
            }),
        );
    }
    return files;
}

// Laravel's skeleton, whose composer.json is `skeleton`, with the package, Halogen and Laravel in it. Each renderer has a
// panel by its ID.
export function phpFixture(
    target: Target,
    halogen: string,
    laravel: string,
    directory: string | undefined,
    skeleton: Record<string, Record<string, unknown>>,
): Fixture {
    const { constructor, user } = phpParts(target.plugin);
    const renderers = renderersOn(target.renderers, halogen);
    const manifest = {
        ...skeleton,
        // A copy keeps the files that Packagist's archive has, without those of `export-ignore`.
        repositories: directory
            ? [
                  {
                      type: 'path',
                      url: directory,
                      options: { symlink: false, reference: 'none', versions: { [target.name]: CHECKOUT } },
                  },
              ]
            : [],
        require: {
            ...skeleton.require,
            [LARAVEL.php]: laravel,
            [HALOGEN.php]: halogen,
            [target.name]: directory ? CHECKOUT : target.version,
        },
        // The test kit's validator of the components' schemas.
        'require-dev': { ...skeleton['require-dev'], 'opis/json-schema': '^2.6.3' },
        // The least Laravel that Halogen allows is checked whatever its advisories say.
        config: { ...skeleton.config, policy: { advisories: { block: false } } },
    };
    const files: Fixture = new Map([
        ['composer.json', `${JSON.stringify(manifest, undefined, 4)}\n`],
        ['.env', render('php/env', { user: user ?? 'App\\Models\\User' })],
        ['routes/console.php', render('php/console', {})],
    ]);
    const providers: string[] = [];
    for (const id of renderers) {
        const { type: renderer } = RENDERERS[id].php;
        const name = id.charAt(0).toUpperCase() + id.slice(1);
        const shared = { class: name, id, renderer, constructor };
        if (target.mode === 'theme') {
            files.set(`tests/Feature/${name}ThemeTest.php`, render('php/ThemeTest', shared));
            continue;
        }
        const added = {
            plugin: `$panel->plugins([\\${constructor}()])`,
            panel: `\\${constructor}($panel)`,
            'icon-set': `$panel->iconSet(\\${constructor}())`,
        }[target.mode as 'plugin' | 'panel' | 'icon-set'];
        files.set(`app/Providers/${name}PanelProvider.php`, render('php/PanelProvider', { ...shared, added }));
        providers.push(`    App\\Providers\\${name}PanelProvider::class,`);
        if (target.mode === 'icon-set') {
            files.set(`tests/Feature/${name}IconSetTest.php`, render('php/IconSetTest', shared));
            continue;
        }
        files.set(
            `tests/Feature/${name}PagesTest.php`,
            render('php/PagesTest', {
                ...shared,
                // The skeleton's own user has a row, and a plugin's needs none.
                user: user ? `new \\${user}` : '\\App\\Models\\User::factory()->create()',
            }),
        );
        if (target.mode === 'panel') {
            continue;
        }
        files.set(
            `tests/Feature/${name}ConformanceTest.php`,
            render('php/ConformanceTest', {
                ...shared,
                package: target.name,
                ids: idsOf('php', target.name)
                    .map((allowed) => `'${allowed}'`)
                    .join(', '),
            }),
        );
    }
    if (providers.length > 0) {
        files.set('bootstrap/providers.php', render('php/providers', { providers: providers.join('\n') }));
    }
    return files;
}

// The version that Composer gives the package of a checkout.
const CHECKOUT = 'dev-checkout';

// The Halogen whose test kit keeps the notifications that a panel with a queued action shows: releases from 0.5.0, and
// before Go's first tag the commit of main that brought them, whose pseudo-version semver orders by its time.
const FIXTURE_NOTIFICATIONS = { release: '0.5.0', commit: '0.0.0-20261218000154-83e5ba9893c9' } as const;

export function hasFixtureNotifications(language: 'rust' | 'go', halogen: string): boolean {
    const version = semver.parse(halogen, {}, true);
    const untagged = language === 'go' && version.major === 0 && version.minor === 0 && version.patch === 0;
    return semver.gte(version.version, untagged ? FIXTURE_NOTIFICATIONS.commit : FIXTURE_NOTIFICATIONS.release);
}

export function write(root: string, files: Fixture): void {
    for (const [path, content] of files) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), content);
    }
}

// Halogen's queued work keeps the user by key, which a model has in its ID field.
const USER = `type user struct{ ID int64 }

func (user) AuthIdentifier() string    { return "1" }
func (user) AuthPassword() string      { return "" }
func (user) AuthRememberToken() string { return "" }`;

function versionOf(version: string): string {
    return `v${semver.parse(version, {}, true).version}`;
}

function render(stub: string, values: Record<string, string>): string {
    const text = readFileSync(new URL(`../fixtures/${stub}.stub`, import.meta.url), 'utf8');
    return `${text
        .replaceAll(/\{\{ (\w+) \}\}/g, (_, name: string) => {
            const value = values[name];
            if (value === undefined) {
                throw new Error(`${stub} has no value for ${name}`);
            }
            return value;
        })
        .trimEnd()}\n`;
}
