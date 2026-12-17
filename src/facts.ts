import { packagesOf } from './names.ts';
import { HALOGEN, goRequirement } from './packages.ts';
import { githubSlug, latest, type Registries } from './registries.ts';
import type { Listing } from './toml.ts';

// A package that its registry doesn't have is `null`.
export interface Facts {
    archived: boolean | null;
    rust?: CrateFacts | null;
    go?: ModuleFacts | null;
}

export interface CrateFacts {
    crate: string;
    latest: string | null;
    license: string | null;
    downloads: number | null;
    trusted_publishing: boolean;
    owners: string[];
    versions: { version: string; published: string | null; halogen: string | null; yanked: boolean }[];
}

export interface ModuleFacts {
    module: string;
    latest: string | null;
    licenses: string[];
    deprecated: boolean;
    repository: string | null;
    versions: { version: string; published: string; halogen: string | null; retracted: boolean }[];
}

export async function factsOf(registries: Registries, listings: Map<string, Listing>): Promise<Record<string, Facts>> {
    const facts: Record<string, Facts> = {};
    for (const [id, listing] of [...listings].sort(([one], [other]) => one.localeCompare(other))) {
        const slug = githubSlug(listing.repository);
        const found: Facts = { archived: slug ? ((await registries.repository(slug))?.archived ?? null) : null };
        for (const { edition, name } of packagesOf(listing)) {
            if (edition === 'rust') {
                found.rust = await crateFacts(registries, name);
            } else {
                found.go = await moduleFacts(registries, name);
            }
        }
        facts[id] = found;
    }
    return facts;
}

async function crateFacts(registries: Registries, crate: string): Promise<CrateFacts | null> {
    const versions = await registries.crateVersions(crate);
    if (!versions) {
        return null;
    }
    const newest = latest(versions, (version) => version.yanked)?.version;
    const release = newest ? await registries.crateRelease(crate, newest) : undefined;
    return {
        crate,
        latest: newest ?? null,
        license: release?.license ?? null,
        downloads: (await registries.crateDownloads(crate)) ?? null,
        trusted_publishing: Boolean(release?.trustpub_data),
        owners: (await registries.crateOwners(crate)).map((owner) => owner.login),
        versions: versions.map(({ version, published, requires, yanked }) => {
            return { version, published: published ?? null, halogen: requires[HALOGEN.rust] ?? null, yanked };
        }),
    };
}

async function moduleFacts(registries: Registries, module: string): Promise<ModuleFacts | null> {
    const found = await registries.goModule(module);
    if (!found) {
        return null;
    }
    const tagged = await registries.goVersions(module);
    const newest = latest(tagged, (version) => version.retracted)?.version;
    const versions: ModuleFacts['versions'] = [];
    for (const { version, commitTime, retracted } of tagged) {
        const halogen = goRequirement((await registries.goMod(module, version)) ?? '', HALOGEN.go) ?? null;
        versions.push({ version, published: commitTime, halogen, retracted });
    }
    return {
        module,
        latest: newest ?? null,
        licenses: [...new Set((found.licenses ?? []).flatMap((license) => license.types))],
        deprecated: found.deprecated,
        repository: newest ? ((await registries.goOrigin(module, newest))?.URL ?? null) : null,
        versions,
    };
}
