import semver from 'semver';

import { goRequirement, HALOGEN } from './packages.ts';
import { idOf, type Edition } from './names.ts';
import type { Registries } from './registries.ts';
import { variable } from './report.ts';

export const RENDERERS = {
    react: {
        rust: { crate: 'halogen-react', type: 'halogen_react::React' },
        go: { path: 'halogenhq.dev/halogen/react', value: 'react.New()' },
    },
} as const;

export type RendererId = keyof typeof RENDERERS;

// The first release whose test kit takes the plugin's value, as the Rust fixture passes it.
const FIRST = '0.4.0';

// The database engines that a plugin's tables and a kit's application are checked on, as the plugin template's CI
// runs them. MySQL's driver serves MariaDB.
export const ENGINES = {
    sqlite: { name: 'SQLite', url: 'sqlite::memory:' },
    postgres: { name: 'PostgreSQL 19', url: 'postgres://postgres:password@127.0.0.1:5432/plugin' },
    mysql: { name: 'MySQL 9.7', url: 'mysql://root:password@127.0.0.1:3306/plugin' },
    mariadb: { name: 'MariaDB 12.3', url: 'mariadb://root:password@127.0.0.1:3307/plugin' },
} as const;

export type EngineId = keyof typeof ENGINES;

// What a listing of each type is checked for. A theme and an icon set have no tables, so they're checked once.
export const MODES = ['plugin', 'theme', 'icon-set', 'kit'] as const;

export type Mode = (typeof MODES)[number];

const PACKAGE = {
    rust: /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/,
    go: /^([a-z0-9-]+\.)+[a-z]{2,}(\/[A-Za-z0-9]([A-Za-z0-9._~-]*[A-Za-z0-9])?)+$/,
    // A kit's starter, which is a GitHub repository.
    kit: /^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}\/[A-Za-z0-9._-]{1,100}$/,
};
// The plugin's type or constructor, then the plugin's own user type where the fixture's lacks what the plugin asks of
// one, of the same crate or package.
const PLUGIN = {
    rust: /^(([a-z_][a-z0-9_]*)(?:::[A-Za-z_][A-Za-z0-9_]*)+)(?:\[(\2(?:::[A-Za-z_][A-Za-z0-9_]*)+)\])?$/,
    go: /^([a-z][a-z0-9_]*)\.([A-Z][A-Za-z0-9_]*)(?:\[\1\.([A-Z][A-Za-z0-9_]*)\])?$/,
};

export interface Inputs {
    edition: string;
    package: string;
    plugin: string;
    renderers: string;
    version: string;
    mode?: string;
    engines?: string;
}

export interface Target {
    edition: Edition;
    name: string;
    id: string;
    plugin: string;
    renderers: RendererId[];
    version: string | undefined;
    mode: Mode;
    engines: EngineId[];
}

export function rustParts(plugin: string): { type: string; user: string | undefined } {
    const [, type = '', , user] = PLUGIN.rust.exec(plugin) ?? [];
    return { type, user };
}

export function goParts(plugin: string): { constructor: string; user: string | undefined } {
    const [, , constructor = '', user] = PLUGIN.go.exec(plugin) ?? [];
    return { constructor, user };
}

// Each input ends up in a fixture's source.
export function targetOf(inputs: Inputs): Target {
    const { edition, package: name, plugin, version, mode = 'plugin', engines = '' } = inputs;
    if (edition !== 'rust' && edition !== 'go') {
        throw new Error(`\`edition\` is \`rust\` or \`go\`, not ${JSON.stringify(edition)}`);
    }
    if (!(MODES as readonly string[]).includes(mode)) {
        throw new Error(`\`mode\` is one of ${MODES.join(', ')}, not ${JSON.stringify(mode)}`);
    }
    const known = Object.keys(ENGINES) as EngineId[];
    const named = engines.split(/[\s,]+/).filter((engine) => engine !== '');
    const stranger = named.find((engine) => !known.includes(engine as EngineId));
    if (stranger) {
        throw new Error(`\`engines\` names ${JSON.stringify(stranger)}, and the check runs ${known.join(', ')}`);
    }
    const checked = mode === 'plugin' || mode === 'kit' ? (named.length > 0 ? named : known) : [];
    if (mode === 'kit') {
        if (!PACKAGE.kit.test(name)) {
            throw new Error(
                `\`package\` isn't a kit's repository, such as \`acme/newsroom-starter\`: ${JSON.stringify(name)}`,
            );
        }
        return {
            edition,
            name,
            id: name.slice(name.indexOf('/') + 1),
            plugin: '',
            renderers: [],
            version: undefined,
            mode,
            engines: checked as EngineId[],
        };
    }
    if (!PACKAGE[edition].test(name)) {
        throw new Error(
            `\`package\` isn't a ${edition === 'rust' ? "crate's name" : "module's path"}: ${JSON.stringify(name)}`,
        );
    }
    if (!PLUGIN[edition].test(plugin)) {
        const like = {
            rust: '`halogen_link_checker::LinkChecker`, or `halogen_link_checker::LinkChecker[halogen_link_checker::CheckUser]` over a user type of its own',
            go: '`linkchecker.New`, or `linkchecker.New[linkchecker.CheckUser]` over a user type of its own',
        };
        throw new Error(`\`plugin\` is a path such as ${like[edition]}, not ${JSON.stringify(plugin)}`);
    }
    if (version && !semver.valid(version)) {
        throw new Error(`\`version\` isn't a semantic version: ${JSON.stringify(version)}`);
    }
    const renderers = Object.keys(RENDERERS) as RendererId[];
    const asked = inputs.renderers.split(/[\s,]+/).filter((renderer) => renderer !== '');
    const unknown = asked.find((renderer) => !renderers.includes(renderer as RendererId));
    if (unknown) {
        throw new Error(`\`renderers\` names ${JSON.stringify(unknown)}, and Halogen has ${renderers.join(', ')}`);
    }
    return {
        edition,
        name,
        id: idOf(edition, name),
        plugin,
        renderers: asked.length > 0 ? renderers.filter((renderer) => asked.includes(renderer)) : renderers,
        version: version || undefined,
        mode: mode as Mode,
        engines: checked as EngineId[],
    };
}

export function targetOfRun(): Target {
    return targetOf({
        edition: variable('EDITION'),
        package: variable('PACKAGE'),
        plugin: variable('PLUGIN'),
        renderers: variable('RENDERERS'),
        version: variable('VERSION'),
        mode: variable('MODE'),
        engines: variable('ENGINES'),
    });
}

// No release to check on throws, since a green check would have checked nothing.
export async function allowedReleases(
    registries: Registries,
    edition: Edition,
    requirement: string,
): Promise<string[]> {
    return edition === 'rust' ? crateReleases(registries, requirement) : moduleReleases(registries, requirement);
}

async function crateReleases(registries: Registries, requirement: string): Promise<string[]> {
    const versions = (await registries.crateVersions(HALOGEN.rust)) ?? [];
    const allowed = versions
        .filter(({ version, yanked }) => !yanked && semver.satisfies(version, cargoRange(requirement)))
        .map(({ version }) => version);
    if (allowed.length === 0) {
        throw new Error(`crates.io has no Halogen release that \`${requirement}\` allows yet`);
    }
    const checked = allowed.filter((version) => semver.gte(version, FIRST)).sort(semver.compare);
    if (checked.length === 0) {
        throw new Error(`\`${requirement}\` allows Halogen ${allowed.join(', ')}, and this check starts at ${FIRST}`);
    }
    return checked;
}

// A module names the least Halogen that it runs on, which Go may take untagged, and a caret's range above it.
async function moduleReleases(registries: Registries, least: string): Promise<string[]> {
    const tagged = (await registries.goVersions(HALOGEN.go))
        .filter(({ version, retracted }) => !retracted && semver.gt(version, least))
        .filter(({ version }) => semver.satisfies(version, `^${semver.valid(least)}`))
        .map(({ version }) => version);
    return [least, ...tagged.sort(semver.compare)];
}

export const LARAVEL = { rust: 'laravel-rust', go: 'go.laravel.com' } as const;

// The Laravel that a Halogen release requires at least, and the newest patch of that minor, which a host may run.
export async function laravelReleases(registries: Registries, edition: Edition, halogen: string): Promise<string[]> {
    if (edition === 'rust') {
        const release = (await registries.crateVersions(HALOGEN.rust))?.find(({ version }) => version === halogen);
        const requirement = release?.requires[LARAVEL.rust];
        if (!requirement) {
            throw new Error(`crates.io has no Halogen ${halogen} that requires ${LARAVEL.rust}`);
        }
        const floor = semver.minVersion(cargoRange(requirement))!.version;
        const tagged = ((await registries.crateVersions(LARAVEL.rust)) ?? []).filter(({ yanked }) => !yanked);
        return withNewestPatch(floor, tagged);
    }
    const floor = goRequirement((await registries.goMod(HALOGEN.go, halogen)) ?? '', LARAVEL.go);
    if (!floor) {
        throw new Error(`Halogen ${halogen}'s go.mod doesn't require ${LARAVEL.go}`);
    }
    const tagged = (await registries.goVersions(LARAVEL.go)).filter(({ retracted }) => !retracted);
    return withNewestPatch(floor, tagged);
}

function withNewestPatch(floor: string, versions: { version: string }[]): string[] {
    const newest = versions
        .map(({ version }) => version)
        .filter((version) => !semver.prerelease(version) && semver.gt(version, floor))
        .filter(
            (version) => semver.major(version) === semver.major(floor) && semver.minor(version) === semver.minor(floor),
        )
        .sort(semver.rcompare)[0];
    return newest ? [floor, newest] : [floor];
}

// Each Halogen release that the check runs on, with each Laravel of it. `halogen` and `laravel` keep one of each.
export async function checkMatrix(
    registries: Registries,
    edition: Edition,
    requirement: string,
    only: { halogen?: string | undefined; laravel?: string | undefined } = {},
): Promise<{ halogen: string; laravel: string }[]> {
    const releases = only.halogen ? [only.halogen] : await allowedReleases(registries, edition, requirement);
    const matrix: { halogen: string; laravel: string }[] = [];
    for (const halogen of releases) {
        const laravel = only.laravel ? [only.laravel] : await laravelReleases(registries, edition, halogen);
        matrix.push(...laravel.map((version) => ({ halogen, laravel: version })));
    }
    return matrix;
}

// A release of Halogen in one edition.
export interface HalogenRelease {
    version: string;
    published: string | undefined;
}

export type HalogenReleases = Record<Edition, HalogenRelease[]>;

// Halogen's releases that are out, without a prerelease or a withdrawn one, from crates.io's index and the module
// proxy.
export async function halogenReleases(registries: Registries): Promise<HalogenReleases> {
    const crates = (await registries.crateVersions(HALOGEN.rust)) ?? [];
    const modules = await registries.goVersions(HALOGEN.go);
    const released = <T>(versions: T[], read: (version: T) => [string, string | undefined, boolean]) =>
        versions.flatMap((version) => {
            const [name, published, withdrawn] = read(version);
            const valid = semver.valid(name);
            return valid && !withdrawn && !semver.prerelease(valid) ? [{ version: valid, published }] : [];
        });
    return {
        rust: released(crates, ({ version, published, yanked }) => [version, published, yanked]),
        go: released(modules, ({ version, commitTime, retracted }) => [version, commitTime, retracted]),
    };
}

// A crate's requirement is Cargo's range, and a module names the least Halogen that it runs on, with the releases
// that a caret allows above it.
export function declaredReleases(edition: Edition, requirement: string, releases: HalogenRelease[]): string[] {
    const versions = releases.flatMap(({ version }) => semver.valid(version) ?? []);
    if (edition === 'rust') {
        const range = cargoRange(requirement);
        return versions.filter((version) => semver.satisfies(version, range));
    }
    const least = semver.valid(requirement);
    if (!least) {
        return [];
    }
    const above = versions.filter((version) => semver.gt(version, least) && semver.satisfies(version, `^${least}`));
    return [least, ...above];
}

export function cargoRange(requirement: string): string {
    const range = requirement
        .split(',')
        .map((part) => part.trim())
        // A bare version is a caret's range in Cargo and that version alone in npm.
        .map((part) => (/^\d/.test(part) && !part.includes('*') ? `^${part}` : part))
        .join(' ');
    if (semver.validRange(range) === null) {
        throw new Error(`Halogen's requirement can't be read: ${JSON.stringify(requirement)}`);
    }
    return range;
}
