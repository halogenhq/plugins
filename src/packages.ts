import semver from 'semver';

import { isOpenSource } from './license.ts';
import { packagesOf, type Edition } from './names.ts';
import { ownershipProblem } from './ownership.ts';
import { latest, type Registries } from './registries.ts';
import type { Listing } from './toml.ts';

export const HALOGEN = { rust: 'halogen', go: 'halogenhq.dev/halogen' } as const;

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

    problems.push(...(await ownerProblems(registries, listing, login)));
    for (const { edition, name } of packagesOf(listing)) {
        const { release, problem } = await releaseOf(registries, edition, name);
        if (release) {
            versions.push(release.version);
            if (listing.pricing.type === 'free' && !licensed(release)) {
                const found = release.licenses.join(', ') || 'none that the registry knows';
                problems.push(`\`${name}\` needs a license that the OSI approves for a free listing, and has ${found}`);
            }
        } else if (listing.pricing.type === 'paid' && problem === undefined) {
            notices.push(`\`${name}\` isn't public: its owner, its versions and its conformance aren't checked`);
        } else {
            problems.push(problem ?? `${REGISTRY[edition]} has no \`${name}\``);
        }
    }
    if (new Set(versions.map((version) => `${semver.major(version)}.${semver.minor(version)}`)).size > 1) {
        problems.push(`its editions' latest releases are ${versions.join(' and ')}: their major and minor must agree`);
    }
    if (listing.pricing.type === 'free' && !(await registries.isPublic(listing.repository))) {
        problems.push(`its repository, ${listing.repository}, isn't public`);
    }
    if (!(await registries.isPublic(listing.docs))) {
        problems.push(`its docs, ${listing.docs}, don't open for everyone`);
    }
    return { problems, notices };
}

export async function ownerProblems(registries: Registries, listing: Listing, login: string): Promise<string[]> {
    const problems: string[] = [];
    for (const { edition, name } of packagesOf(listing)) {
        const { release } = await releaseOf(registries, edition, name);
        const problem = release && (await ownershipProblem(registries, edition, name, release.version, login));
        if (problem) {
            problems.push(problem);
        }
        // No registry says who owns a package that isn't public, so the listing's own authors do.
        if (!release && !listing.authors.some((author) => author.toLowerCase() === login.toLowerCase())) {
            problems.push(`@${login} isn't among the authors of \`${listing.id}\`, and no registry has \`${name}\``);
        }
    }
    return problems;
}

const REGISTRY = { rust: 'crates.io', go: 'pkg.go.dev' } as const;

// Neither key is set when the registry has no such package.
export async function releaseOf(
    registries: Registries,
    edition: Edition,
    name: string,
): Promise<{ release?: Release; problem?: string }> {
    return edition === 'rust' ? crateRelease(registries, name) : moduleRelease(registries, name);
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

function licensed(release: Release): boolean {
    return release.licenses.length > 0 && release.licenses.every(isOpenSource);
}
