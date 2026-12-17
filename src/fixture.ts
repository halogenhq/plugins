import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import semver from 'semver';

import { goParts, RENDERERS, rustParts, type Target } from './compatibility.ts';

export type Fixture = Map<string, string>;

// `laravel` is one release, which Halogen's requirement allows. `aliases` are the icon aliases of Halogen's contract,
// which an icon set draws.
export function rustFixture(
    target: Target,
    halogen: string,
    laravel: string,
    directory: string | undefined,
    aliases: string[] = [],
): Fixture {
    const drivers = target.mode === 'plugin' ? ['sqlite', 'postgres', 'mysql'] : ['sqlite'];
    const files: Fixture = new Map([
        ['lib.rs', ''],
        [
            'Cargo.toml',
            render('rust/Cargo.toml', {
                halogen,
                laravel,
                drivers: drivers.map((driver) => `"database-${driver}"`).join(', '),
                renderers: target.renderers.map((id) => `${RENDERERS[id].rust.crate} = "=${halogen}"`).join('\n'),
                package: target.name,
                source: directory ? `{ path = ${JSON.stringify(directory)} }` : `"=${target.version}"`,
            }),
        ],
    ]);
    const { type: plugin, user } = rustParts(target.plugin);
    for (const id of target.renderers) {
        const { type: renderer } = RENDERERS[id].rust;
        if (target.mode === 'theme') {
            files.set(`tests/${id}.rs`, render('rust/theme.rs', { plugin, renderer }));
            continue;
        }
        // The test kit's user, unless the plugin brings its own, whose `Default` signs in.
        const signed = user
            ? { user, user_value: `<${user} as Default>::default()` }
            : { user: 'halogen::testing::FixtureUser', user_value: 'halogen::testing::FixtureUser::new(1, "Ada")' };
        const icons =
            target.mode === 'icon-set'
                ? render('rust/icons.rs', {
                      aliases: aliases.map((alias) => `\n        .has("panel.icons.${alias}")`).join(''),
                  })
                : '';
        files.set(
            `tests/${id}.rs`,
            render('rust/conformance.rs', { plugin, renderer, ...signed, id: target.id, icons }),
        );
    }
    return files;
}

export function goFixture(
    target: Target,
    halogen: string,
    laravel: string,
    directory: string | undefined,
    aliases: string[] = [],
): Fixture {
    const { constructor, user } = goParts(target.plugin);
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
    for (const id of target.renderers) {
        const { path, value } = RENDERERS[id].go;
        const shared = { renderer_import: path, renderer: value, package: target.name, constructor };
        if (target.mode === 'theme') {
            files.set(`${id}/theme_test.go`, render('go/theme_test.go', shared));
            continue;
        }
        const icons = target.mode === 'icon-set';
        files.set(
            `${id}/conformance_test.go`,
            render('go/conformance_test.go', {
                ...shared,
                // The fixture imports the package under a name that none of its own has.
                user: user ? `type user = checked.${user}` : USER,
                id: target.id,
                webtest: icons ? '\n\t"go.laravel.com/webtest"' : '',
                icons: icons
                    ? render('go/icons_test.go', {
                          aliases: aliases.map((alias) => `\t\tprops.Has("panel.icons.${alias}")`).join('\n'),
                      })
                    : '',
            }),
        );
    }
    return files;
}

// The contract lists each alias as a `const` of `IconAlias`'s `oneOf`, with its description.
export function iconAliasesOf(schema: string): string[] {
    const { $defs } = JSON.parse(schema) as { $defs?: { IconAlias?: { oneOf?: { const?: unknown }[] } } };
    return ($defs?.IconAlias?.oneOf ?? []).flatMap(({ const: alias }) => (typeof alias === 'string' ? [alias] : []));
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
