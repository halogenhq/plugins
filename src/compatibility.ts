import semver from 'semver';

import { matchingVersions } from './composer.ts';
import { goRequirement, HALOGEN } from './packages.ts';
import { idOf, LANGUAGES, type Language } from './names.ts';
import type { PackageVersion, Registries } from './registries.ts';
import { variable } from './report.ts';

// `since` is the first Halogen release with the renderer. Every release has React.
export const RENDERERS = {
    react: {
        rust: { crate: 'halogen-react', type: 'halogen_react::React' },
        go: { path: 'halogenhq.dev/halogen/react', value: 'react.New()' },
        // Halogen's own package holds it.
        php: { type: 'Halogen\\React\\React' },
    },
    vue: {
        since: '0.7.0',
        rust: { crate: 'halogen-vue', type: 'halogen_vue::Vue' },
        go: { path: 'halogenhq.dev/halogen/vue', value: 'vue.New()' },
        php: { type: 'Halogen\\Vue\\Vue' },
    },
    svelte: {
        since: '0.7.0',
        rust: { crate: 'halogen-svelte', type: 'halogen_svelte::Svelte' },
        go: { path: 'halogenhq.dev/halogen/svelte', value: 'svelte.New()' },
        php: { type: 'Halogen\\Svelte\\Svelte' },
    },
} as const;

export const SKELETON = 'laravel/laravel';

export type RendererId = keyof typeof RENDERERS;

// The renderers that a Halogen release has. A pseudo-version of Go's is older than its first tag, which has React alone.
export function renderersOn(renderers: readonly RendererId[], halogen: string): RendererId[] {
    const { version } = semver.parse(halogen, {}, true);
    return renderers.filter((id) => id === 'react' || semver.gte(version, RENDERERS[id].since));
}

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

// What Laravel's skeleton reads: the connection's name beside the URL, and SQLite's database on its own.
export function databaseOf(engine: EngineId, sqlite: string): Record<string, string> {
    return engine === 'sqlite'
        ? { DB_CONNECTION: 'sqlite', DB_DATABASE: sqlite }
        : { DB_CONNECTION: engine === 'postgres' ? 'pgsql' : engine, DB_URL: ENGINES[engine].url };
}

export type EngineId = keyof typeof ENGINES;

// What a listing of each type is checked for. A theme and an icon set have no tables, so they're checked once. A package
// whose application sets up the panel itself, as one of a translation driver, is a plugin's listing checked as a `panel`.
export const MODES = ['plugin', 'panel', 'theme', 'icon-set', 'kit'] as const;

export type Mode = (typeof MODES)[number];

const PACKAGE: Record<Language | 'kit', RegExp> = {
    rust: /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/,
    go: /^([a-z0-9-]+\.)+[a-z]{2,}(\/[A-Za-z0-9]([A-Za-z0-9._~-]*[A-Za-z0-9])?)+$/,
    php: /^[a-z0-9]+([_.-][a-z0-9]+)*\/[a-z0-9]+(([_.]|-{1,2})[a-z0-9]+)*$/,
    // A kit's starter, which is a GitHub repository.
    kit: /^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}\/[A-Za-z0-9._-]{1,100}$/,
};
// The plugin's type or constructor, then the plugin's own user type where the fixture's lacks what the plugin asks of
// one, of the same crate, package or vendor.
const PLUGIN: Record<Language, RegExp> = {
    rust: /^(([a-z_][a-z0-9_]*)(?:::[A-Za-z_][A-Za-z0-9_]*)+(?:<\2(?:::[A-Za-z_][A-Za-z0-9_]*)+>)?)(?:\[(\2(?:::[A-Za-z_][A-Za-z0-9_]*)+)\])?$/,
    go: /^([a-z][a-z0-9_]*)\.([A-Z][A-Za-z0-9_]*)(?:\[\1\.([A-Z][A-Za-z0-9_]*)\])?$/,
    php: /^(([A-Za-z_]\w*)(?:\\[A-Za-z_]\w*)+)::([A-Za-z_]\w*)(?:\[(\2(?:\\[A-Za-z_]\w*)+)\])?$/,
};

const PACKAGE_KIND: Record<Language, string> = {
    rust: "crate's name",
    go: "module's path",
    php: "Composer package's name",
};

const PLUGIN_EXAMPLE: Record<Language, string> = {
    rust: '`halogen_link_checker::LinkChecker`, or `halogen_link_checker::LinkChecker[halogen_link_checker::CheckUser]` over a user type of its own',
    go: '`linkchecker.New`, or `linkchecker.New[linkchecker.CheckUser]` over a user type of its own',
    php: '`Acme\\LinkChecker\\LinkChecker::make`, or `Acme\\LinkChecker\\LinkChecker::make[Acme\\LinkChecker\\CheckUser]` over a user model of its own',
};

export interface Inputs {
    language: string;
    package: string;
    plugin: string;
    renderers: string;
    version: string;
    mode?: string;
    engines?: string;
}

export interface Target {
    language: Language;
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

export function phpParts(plugin: string): { constructor: string; user: string | undefined } {
    const [, type = '', , method = '', user] = PLUGIN.php.exec(plugin) ?? [];
    return { constructor: `${type}::${method}`, user };
}

// Each input ends up in a fixture's source.
export function targetOf(inputs: Inputs): Target {
    const { package: name, plugin, version, mode = 'plugin', engines = '' } = inputs;
    const language = LANGUAGES.find((known) => known === inputs.language);
    if (!language) {
        throw new Error(`\`language\` is one of ${LANGUAGES.join(', ')}, not ${JSON.stringify(inputs.language)}`);
    }
    if (!(MODES as readonly string[]).includes(mode)) {
        throw new Error(`\`mode\` is one of ${MODES.join(', ')}, not ${JSON.stringify(mode)}`);
    }
    if (mode === 'panel' && language !== 'php') {
        throw new Error(
            `\`mode\` is panel for a Composer package alone, and ${JSON.stringify(name)} is a ${language} one`,
        );
    }
    const known = Object.keys(ENGINES) as EngineId[];
    const named = engines.split(/[\s,]+/).filter((engine) => engine !== '');
    const stranger = named.find((engine) => !known.includes(engine as EngineId));
    if (stranger) {
        throw new Error(`\`engines\` names ${JSON.stringify(stranger)}, and the check runs ${known.join(', ')}`);
    }
    const checked = mode === 'plugin' || mode === 'panel' || mode === 'kit' ? (named.length > 0 ? named : known) : [];
    if (mode === 'kit') {
        if (!PACKAGE.kit.test(name)) {
            throw new Error(
                `\`package\` isn't a kit's repository, such as \`acme/newsroom-starter\`: ${JSON.stringify(name)}`,
            );
        }
        return {
            language,
            name,
            id: name.slice(name.indexOf('/') + 1),
            plugin: '',
            renderers: [],
            version: undefined,
            mode,
            engines: checked as EngineId[],
        };
    }
    if (!PACKAGE[language].test(name)) {
        throw new Error(`\`package\` isn't a ${PACKAGE_KIND[language]}: ${JSON.stringify(name)}`);
    }
    if (!PLUGIN[language].test(plugin)) {
        throw new Error(`\`plugin\` is a path such as ${PLUGIN_EXAMPLE[language]}, not ${JSON.stringify(plugin)}`);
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
        language,
        name,
        id: idOf(language, name),
        plugin,
        renderers: asked.length > 0 ? renderers.filter((renderer) => asked.includes(renderer)) : renderers,
        version: version || undefined,
        mode: mode as Mode,
        engines: checked as EngineId[],
    };
}

export function targetOfRun(): Target {
    return targetOf({
        language: variable('LANGUAGE'),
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
    language: Language,
    requirement: string,
): Promise<string[]> {
    return { rust: crateReleases, go: moduleReleases, php: packageReleases }[language](registries, requirement);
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

// An application takes stable releases alone, whatever a package's own constraint would let in.
async function packageReleases(registries: Registries, constraint: string): Promise<string[]> {
    const allowed = matchingVersions(constraint, stable((await registries.packageVersions(HALOGEN.php)) ?? []));
    if (allowed.length === 0) {
        throw new Error(`Packagist has no Halogen release that \`${constraint}\` allows yet`);
    }
    return allowed;
}

function stable(versions: { version: string }[]): string[] {
    return versions.map(({ version }) => version).filter((version) => !semver.prerelease(version));
}

export const LARAVEL = { rust: 'laravel-rust', go: 'go.laravel.com', php: 'laravel/framework' } as const;

// The Laravel that a Halogen release requires at least, and the newest patch of that minor, which a host may run. In
// PHP, a release allows Laravel's later minors too, so it runs on the newest of each major that it allows.
export async function laravelReleases(registries: Registries, language: Language, halogen: string): Promise<string[]> {
    if (language === 'rust') {
        const release = (await registries.crateVersions(HALOGEN.rust))?.find(({ version }) => version === halogen);
        const requirement = release?.requires[LARAVEL.rust];
        if (!requirement) {
            throw new Error(`crates.io has no Halogen ${halogen} that requires ${LARAVEL.rust}`);
        }
        const floor = semver.minVersion(cargoRange(requirement))!.version;
        const tagged = ((await registries.crateVersions(LARAVEL.rust)) ?? []).filter(({ yanked }) => !yanked);
        return withNewestPatch(floor, tagged);
    }
    if (language === 'php') {
        const release = (await registries.packageVersions(HALOGEN.php))?.find(({ version }) => version === halogen);
        const constraint = release?.requires[LARAVEL.php];
        if (!constraint) {
            throw new Error(`Packagist has no Halogen ${halogen} that requires ${LARAVEL.php}`);
        }
        const allowed = matchingVersions(constraint, stable((await registries.packageVersions(LARAVEL.php)) ?? []));
        if (allowed.length === 0) {
            throw new Error(`Packagist has no ${LARAVEL.php} that Halogen ${halogen} allows`);
        }
        const newest = Map.groupBy(allowed, (version) => semver.major(version)).values();
        return [...new Set([allowed[0]!, ...newest.map((versions) => versions.at(-1)!)])];
    }
    const floor = goRequirement((await registries.goMod(HALOGEN.go, halogen)) ?? '', LARAVEL.go);
    if (!floor) {
        throw new Error(`Halogen ${halogen}'s go.mod doesn't require ${LARAVEL.go}`);
    }
    const tagged = (await registries.goVersions(LARAVEL.go)).filter(({ retracted }) => !retracted);
    return withNewestPatch(floor, tagged);
}

// The newest release of Laravel's skeleton that allows the Laravel, with its composer.json's own requirement.
export async function skeletonOf(registries: Registries, laravel: string): Promise<string> {
    const versions = (await registries.packageVersions(SKELETON)) ?? [];
    const allows = ({ version, requires }: PackageVersion) =>
        !semver.prerelease(version) &&
        requires[LARAVEL.php] !== undefined &&
        matchingVersions(requires[LARAVEL.php]!, [laravel]).length > 0;
    const newest = versions.toSorted((one, other) => semver.rcompare(one.version, other.version)).find(allows);
    if (!newest) {
        throw new Error(`Packagist has no ${SKELETON} for Laravel ${laravel}`);
    }
    return newest.version;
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

// Each Halogen release that the check runs on, with each Laravel of it. `halogen` and `laravel` keep one of each, and a
// release with none of the plugin's renderers is left out.
export async function checkMatrix(
    registries: Registries,
    language: Language,
    requirement: string,
    renderers: readonly RendererId[],
    only: { halogen?: string | undefined; laravel?: string | undefined } = {},
): Promise<{ halogen: string; laravel: string }[]> {
    const allowed = only.halogen ? [only.halogen] : await allowedReleases(registries, language, requirement);
    const releases = allowed.filter((halogen) => renderersOn(renderers, halogen).length > 0);
    if (releases.length === 0) {
        throw new Error(`Halogen ${allowed.join(', ')} has no renderer ${renderers.join(' or ')}`);
    }
    const matrix: { halogen: string; laravel: string }[] = [];
    for (const halogen of releases) {
        const laravel = only.laravel ? [only.laravel] : await laravelReleases(registries, language, halogen);
        matrix.push(...laravel.map((version) => ({ halogen, laravel: version })));
    }
    return matrix;
}

// A release of Halogen in one language.
export interface HalogenRelease {
    version: string;
    published: string | undefined;
}

export type HalogenReleases = Record<Language, HalogenRelease[]>;

// Halogen's releases that are out, without a prerelease or a withdrawn one, from crates.io's index, the module proxy
// and Packagist.
export async function halogenReleases(registries: Registries): Promise<HalogenReleases> {
    const crates = (await registries.crateVersions(HALOGEN.rust)) ?? [];
    const modules = await registries.goVersions(HALOGEN.go);
    const packages = (await registries.packageVersions(HALOGEN.php)) ?? [];
    const released = <T>(versions: T[], read: (version: T) => [string, string | undefined, boolean]) =>
        versions.flatMap((version) => {
            const [name, published, withdrawn] = read(version);
            const valid = semver.valid(name);
            return valid && !withdrawn && !semver.prerelease(valid) ? [{ version: valid, published }] : [];
        });
    return {
        rust: released(crates, ({ version, published, yanked }) => [version, published, yanked]),
        go: released(modules, ({ version, commitTime, retracted }) => [version, commitTime, retracted]),
        php: released(packages, ({ version, published }) => [version, published, false]),
    };
}

// A crate's requirement is Cargo's range, a Composer package's is Composer's, and a module names the least Halogen that
// it runs on, with the releases that a caret allows above it.
export function declaredReleases(language: Language, requirement: string, releases: HalogenRelease[]): string[] {
    const versions = releases.flatMap(({ version }) => semver.valid(version) ?? []);
    if (language === 'rust') {
        const range = cargoRange(requirement);
        return versions.filter((version) => semver.satisfies(version, range));
    }
    if (language === 'php') {
        return matchingVersions(requirement, versions);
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
