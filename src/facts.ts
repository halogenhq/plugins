import { HALOGEN, goRequirement, licensesOf } from './packages.ts';
import { latest, type Registries } from './registries.ts';

// What the registries say of a listing's packages. A package that its registry doesn't have is `null`.
export interface Facts {
    archived: boolean | null;
    rust?: CrateFacts | null;
    go?: ModuleFacts | null;
    php?: PackageFacts | null;
}

export interface CrateFacts {
    crate: string;
    latest: string | null;
    license: string | null;
    repository: string | null;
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

export interface PackageFacts {
    package: string;
    latest: string | null;
    license: string | null;
    abandoned: boolean;
    repository: string | null;
    versions: { version: string; published: string | null; halogen: string | null }[];
}

export async function crateFacts(registries: Registries, crate: string): Promise<CrateFacts | null> {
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
        repository: release?.repository ?? null,
        trusted_publishing: Boolean(release?.trustpub_data),
        owners: (await registries.crateOwners(crate)).map((owner) => owner.login),
        versions: versions.map(({ version, published, requires, yanked }) => {
            return { version, published: published ?? null, halogen: requires[HALOGEN.rust] ?? null, yanked };
        }),
    };
}

export async function moduleFacts(registries: Registries, module: string): Promise<ModuleFacts | null> {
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

export async function packageFacts(registries: Registries, name: string): Promise<PackageFacts | null> {
    const versions = await registries.packageVersions(name);
    if (!versions) {
        return null;
    }
    const newest = latest(versions, () => false);
    return {
        package: name,
        latest: newest?.version ?? null,
        license: newest ? (licensesOf(newest)[0] ?? null) : null,
        abandoned: versions.some((version) => version.abandoned),
        repository: newest?.source?.url ?? null,
        versions: versions.map(({ version, published, requires }) => {
            return { version, published: published ?? null, halogen: requires[HALOGEN.php] ?? null };
        }),
    };
}
