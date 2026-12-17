import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import semver from 'semver';

import { goParts, RENDERERS, rustParts, type Target } from './compatibility.ts';

export type Fixture = Map<string, string>;

// `laravel` is the Halogen release's own requirement: a wider one could resolve a second copy of laravel-rust.
export function rustFixture(target: Target, halogen: string, laravel: string, directory: string | undefined): Fixture {
    const files: Fixture = new Map([
        ['lib.rs', ''],
        [
            'Cargo.toml',
            render('rust/Cargo.toml', {
                halogen,
                laravel,
                renderers: target.renderers.map((id) => `${RENDERERS[id].rust.crate} = "=${halogen}"`).join('\n'),
                package: target.name,
                source: directory ? `{ path = ${JSON.stringify(directory)} }` : `"=${target.version}"`,
            }),
        ],
    ]);
    // The test kit's user, unless the plugin brings its own, whose `Default` signs in.
    const { type: plugin, user } = rustParts(target.plugin);
    const signed = user
        ? { user, user_value: `<${user} as Default>::default()` }
        : { user: 'halogen::testing::FixtureUser', user_value: 'halogen::testing::FixtureUser::new(1, "Ada")' };
    for (const id of target.renderers) {
        const { type } = RENDERERS[id].rust;
        files.set(
            `tests/${id}.rs`,
            render('rust/conformance.rs', { plugin, renderer: type, ...signed, id: target.id }),
        );
    }
    return files;
}

export function goFixture(target: Target, halogen: string, directory: string | undefined): Fixture {
    const { constructor, user } = goParts(target.plugin);
    const major = /\/v(\d+)$/.exec(target.name)?.[1] ?? '0';
    const files: Fixture = new Map([
        [
            'go.mod',
            render('go/go.mod', {
                halogen: versionOf(halogen),
                package: target.name,
                // A replaced module's version is any that its path's major allows.
                version: directory ? `v${major}.0.0` : versionOf(target.version ?? ''),
                replace: directory ? `\nreplace ${target.name} => ${directory}` : '',
            }),
        ],
    ]);
    for (const id of target.renderers) {
        const { path, value } = RENDERERS[id].go;
        files.set(
            `${id}/conformance_test.go`,
            render('go/conformance_test.go', {
                renderer_import: path,
                renderer: value,
                package: target.name,
                // The fixture imports the package under a name that none of its own has.
                constructor,
                user: user ? `type user = checked.${user}` : USER,
                id: target.id,
            }),
        );
    }
    return files;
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
