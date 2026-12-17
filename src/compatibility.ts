import semver from 'semver';

import { HALOGEN } from './packages.ts';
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

const PACKAGE = {
    rust: /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/,
    go: /^([a-z0-9-]+\.)+[a-z]{2,}(\/[A-Za-z0-9]([A-Za-z0-9._~-]*[A-Za-z0-9])?)+$/,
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
}

export interface Target {
    edition: Edition;
    name: string;
    id: string;
    plugin: string;
    renderers: RendererId[];
    version: string | undefined;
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
    const { edition, package: name, plugin, version } = inputs;
    if (edition !== 'rust' && edition !== 'go') {
        throw new Error(`\`edition\` is \`rust\` or \`go\`, not ${JSON.stringify(edition)}`);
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
    const known = Object.keys(RENDERERS) as RendererId[];
    const asked = inputs.renderers.split(/[\s,]+/).filter((renderer) => renderer !== '');
    const unknown = asked.find((renderer) => !known.includes(renderer as RendererId));
    if (unknown) {
        throw new Error(`\`renderers\` names ${JSON.stringify(unknown)}, and Halogen has ${known.join(', ')}`);
    }
    return {
        edition,
        name,
        id: idOf(edition, name),
        plugin,
        renderers: asked.length > 0 ? known.filter((renderer) => asked.includes(renderer)) : known,
        version: version || undefined,
    };
}

export function targetOfRun(): Target {
    return targetOf({
        edition: variable('EDITION'),
        package: variable('PACKAGE'),
        plugin: variable('PLUGIN'),
        renderers: variable('RENDERERS'),
        version: variable('VERSION'),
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
