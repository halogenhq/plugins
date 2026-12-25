import { packagesOf } from './names.ts';
import { HALOGEN } from './packages.ts';
import { githubSlug, type Registries } from './registries.ts';
import type { Listing } from './toml.ts';

const OWN_REPOSITORY = 'halogenhq/halogen';
const OWN_MODULES = 'halogenhq.dev/';

export interface Unlisted {
    crates: string[];
    modules: string[];
    packages: string[];
}

export async function unlistedPackages(registries: Registries, listings: Map<string, Listing>): Promise<Unlisted> {
    const listed = new Set([...listings.values()].flatMap(packagesOf).map(({ name }) => name));
    const crates = (await registries.crateDependents(HALOGEN.rust))
        .filter(({ repository }) => !repository || githubSlug(repository) !== OWN_REPOSITORY)
        .map(({ crate }) => crate);
    const modules = await registries.goDependents(HALOGEN.go, OWN_MODULES);
    const packages = await registries.packageDependents(HALOGEN.php);
    const missing = (names: string[]) => [...new Set(names)].filter((name) => !listed.has(name)).sort();
    return { crates: missing(crates), modules: missing(modules), packages: missing(packages) };
}

export function issueOf({ crates, modules, packages }: Unlisted): string {
    const section = (title: string, names: string[], url: string) =>
        names.length === 0 ? [] : ['', `## ${title}`, '', ...names.map((name) => `- [\`${name}\`](${url}${name})`)];
    const lines = [
        ...section('Crates', crates, 'https://crates.io/crates/'),
        ...section('Go modules', modules, 'https://pkg.go.dev/'),
        ...section('Composer packages', packages, 'https://packagist.org/packages/'),
    ];
    if (lines.length === 0) {
        return '';
    }
    const lead =
        'These packages depend on Halogen and have no listing. Some are applications or tools. A plugin is listed by ' +
        'its author alone, so invite them.';
    return `${[lead, ...lines].join('\n')}\n`;
}
