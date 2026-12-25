import semver from 'semver';

import { isOpenSource } from './license.ts';
import { packagesOf, startersOf, type Language } from './names.ts';
import { ownershipProblem, starterProblem } from './ownership.ts';
import { githubSlug, latest, type Registries } from './registries.ts';
import type { Listing } from './toml.ts';

export const HALOGEN = { rust: 'halogen', go: 'halogenhq.dev/halogen', php: 'halogen/halogen' } as const;

export interface Release {
    version: string;
    halogen: string;
    licenses: string[];
}

export interface Findings {
    problems: string[];
    notices: string[];
}

export async function checkListing(registries: Registries, listing: Listing, login: string): Promise<Findings> {
    const problems: string[] = [];
    const notices: string[] = [];
    const versions: string[] = [];

    const free = listing.price.model === 'free';

    problems.push(...(await ownerProblems(registries, listing, login)));
    for (const { language, name } of packagesOf(listing)) {
        const { release, problem } = await releaseOf(registries, language, name);
        if (release) {
            versions.push(release.version);
            if (free && !licensed(release.licenses)) {
                const found = release.licenses.join(', ') || 'none that the registry knows';
                problems.push(`\`${name}\` needs a license that the OSI approves for a free listing, and has ${found}`);
            }
        } else if (!free && problem === undefined) {
            notices.push(`\`${name}\` isn't public: its owner, its versions and its conformance aren't checked`);
        } else {
            problems.push(problem ?? `${REGISTRY[language]} has no \`${name}\``);
        }
    }
    for (const { repository: url } of startersOf(listing)) {
        const slug = githubSlug(url);
        const repository = slug ? await registries.repository(slug) : undefined;
        if (repository && free && !licensed(repository.license ? [repository.license.spdx_id] : [])) {
            const found = repository.license?.spdx_id ?? 'none that GitHub knows';
            problems.push(`${url} needs a license that the OSI approves for a free listing, and has ${found}`);
        } else if (!repository && free) {
            problems.push(`its starter, ${url}, isn't a public repository`);
        } else if (!repository) {
            notices.push(`${url} isn't public: its owner and its build aren't checked`);
        }
    }
    if (new Set(versions.map((version) => `${semver.major(version)}.${semver.minor(version)}`)).size > 1) {
        problems.push(`its packages' latest releases are ${versions.join(' and ')}: their major and minor must agree`);
    }
    if (free && !(await registries.isPublic(listing.repository))) {
        problems.push(`its repository, ${listing.repository}, isn't public`);
    }
    if (!(await registries.isPublic(listing.docs))) {
        problems.push(`its docs, ${listing.docs}, don't open for everyone`);
    }
    return { problems, notices };
}

export async function ownerProblems(registries: Registries, listing: Listing, login: string): Promise<string[]> {
    const problems: string[] = [];
    // No registry says who owns a package or a repository that isn't public, so the listing's own authors do.
    const isAuthor = listing.authors.includes(login.toLowerCase());
    for (const { language, name } of packagesOf(listing)) {
        const { release } = await releaseOf(registries, language, name);
        const problem = release && (await ownershipProblem(registries, language, name, release.version, login));
        if (problem) {
            problems.push(problem);
        }
        if (!release && !isAuthor) {
            problems.push(`@${login} isn't among the authors of \`${listing.id}\`, and no registry has \`${name}\``);
        }
    }
    for (const { repository: url } of startersOf(listing)) {
        const slug = githubSlug(url);
        if (slug && (await registries.repository(slug))) {
            const problem = await starterProblem(registries, url, login);
            if (problem) {
                problems.push(problem);
            }
        } else if (!isAuthor) {
            problems.push(`@${login} isn't among the authors of \`${listing.id}\`, and ${url} isn't public`);
        }
    }
    return problems;
}

const REGISTRY: Record<Language, string> = { rust: 'crates.io', go: 'pkg.go.dev', php: 'Packagist' };

// Neither key is set when the registry has no such package.
export async function releaseOf(
    registries: Registries,
    language: Language,
    name: string,
): Promise<{ release?: Release; problem?: string }> {
    return { rust: crateRelease, go: moduleRelease, php: packageRelease }[language](registries, name);
}

async function crateRelease(registries: Registries, name: string): Promise<{ release?: Release; problem?: string }> {
    const versions = await registries.crateVersions(name);
    if (!versions) {
        return {};
    }
    const release = latest(versions, (version) => version.yanked);
    if (!release) {
        return { problem: `every version of \`${name}\` is yanked` };
    }
    const halogen = release.requires[HALOGEN.rust];
    if (!halogen) {
        return { problem: `\`${name}\` ${release.version} doesn't depend on \`${HALOGEN.rust}\`` };
    }
    const license = (await registries.crateRelease(name, release.version))?.license;
    return { release: { version: release.version, halogen, licenses: license ? [license] : [] } };
}

async function moduleRelease(registries: Registries, name: string): Promise<{ release?: Release; problem?: string }> {
    const module = await registries.goModule(name);
    if (!module) {
        return {};
    }
    if (module.deprecated) {
        return { problem: `\`${name}\` is deprecated` };
    }
    const release = latest(await registries.goVersions(name), (version) => version.retracted);
    if (!release) {
        return { problem: `\`${name}\` has no tagged version that isn't retracted` };
    }
    const halogen = goRequirement((await registries.goMod(name, release.version)) ?? '', HALOGEN.go);
    if (!halogen) {
        return { problem: `\`${name}\` ${release.version} doesn't require \`${HALOGEN.go}\`` };
    }
    const licenses = (module.licenses ?? []).flatMap((license) => license.types);
    return { release: { version: release.version, halogen, licenses } };
}

// Composer reads several licenses as a choice between them.
export function licensesOf({ licenses }: { licenses: string[] }): string[] {
    return licenses.length > 1 ? [licenses.map((license) => `(${license})`).join(' OR ')] : licenses;
}

async function packageRelease(registries: Registries, name: string): Promise<{ release?: Release; problem?: string }> {
    const versions = await registries.packageVersions(name);
    if (!versions) {
        return {};
    }
    if (versions.some((version) => version.abandoned)) {
        return { problem: `\`${name}\` is abandoned` };
    }
    const release = latest(versions, () => false);
    if (!release) {
        return { problem: `\`${name}\` has no tag that is a semantic version` };
    }
    const halogen = release.requires[HALOGEN.php];
    if (!halogen) {
        return { problem: `\`${name}\` ${release.version} doesn't require \`${HALOGEN.php}\`` };
    }
    return { release: { version: release.version, halogen, licenses: licensesOf(release) } };
}

export function goRequirement(goMod: string, module: string): string | undefined {
    for (const line of goMod.split('\n')) {
        const [path, version] = line
            .replace(/\/\/.*/, '')
            .replace(/^\s*require\s/, '')
            .trim()
            .split(/\s+/);
        if (path === module && version && semver.valid(version)) {
            return version;
        }
    }
    return undefined;
}

function licensed(licenses: string[]): boolean {
    return licenses.length > 0 && licenses.every(isOpenSource);
}
