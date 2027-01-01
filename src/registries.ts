import semver from 'semver';

import type { Http } from './http.ts';

export interface CrateVersion {
    version: string;
    yanked: boolean;
    published: string | undefined;
    requires: Record<string, string>;
}

export interface CrateRelease {
    license: string | null;
    repository: string | null;
    trustpub_data: unknown;
}

export interface CrateOwner {
    kind: 'user' | 'team';
    login: string;
    github_username_matches?: boolean;
}

export interface GoModule {
    path: string;
    version: string;
    commitTime: string;
    deprecated: boolean;
    retracted: boolean;
    licenses?: { types: string[]; filePath: string }[];
}

export interface GoVersion {
    modulePath: string;
    version: string;
    commitTime: string;
    retracted: boolean;
}

export interface Origin {
    URL: string;
    Subdir?: string;
    Hash?: string;
}

// A tagged release on Packagist, without the `v` of its tag.
export interface PackageVersion {
    version: string;
    published: string | undefined;
    requires: Record<string, string>;
    licenses: string[];
    source: { url: string; reference: string } | undefined;
    // Packagist marks the whole package, some with the name of the one that replaces it.
    abandoned: boolean;
}

export interface Repository {
    full_name: string;
    private: boolean;
    archived: boolean;
    owner: { login: string };
    license?: { spdx_id: string } | null;
    stargazers_count?: number;
}

interface IndexLine {
    vers: string;
    yanked: boolean;
    pubtime?: string;
    deps: { name: string; package?: string; req: string; kind?: string }[];
}

interface ComposerVersion {
    version: string;
    time?: string;
    'published-time'?: string;
    require?: Record<string, string>;
    license?: string[] | null;
    source?: { url: string; reference: string } | null;
    abandoned?: boolean | string | null;
}

interface Page<T> {
    items: T[] | null;
    nextPageToken?: string;
}

// Each registry's documented interface alone: nothing crawls a website.
export class Registries {
    private readonly http: Http;

    constructor(http: Http) {
        this.http = http;
    }

    async crateVersions(name: string): Promise<CrateVersion[] | undefined> {
        const lines = await this.http.text(`https://index.crates.io/${indexPath(name)}`);
        return lines
            ?.split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const { vers, yanked, pubtime, deps } = JSON.parse(line) as IndexLine;
                const normal = deps.filter((dep) => (dep.kind ?? 'normal') === 'normal');
                const requires = Object.fromEntries(normal.map((dep) => [dep.package ?? dep.name, dep.req]));
                return { version: vers, yanked, published: pubtime, requires };
            });
    }

    async crateRelease(name: string, version: string): Promise<CrateRelease | undefined> {
        const url = `https://crates.io/api/v1/crates/${name}/${version}`;
        return (await this.http.json<{ version: CrateRelease }>(url))?.version;
    }

    // The downloads of the last 90 days, which crates.io counts only when it is asked to include them.
    async crateRecentDownloads(name: string): Promise<number | undefined> {
        const url = `https://crates.io/api/v1/crates/${name}?include=downloads`;
        return (
            (await this.http.json<{ crate: { recent_downloads: number | null } }>(url))?.crate.recent_downloads ??
            undefined
        );
    }

    // The `.crate` as Cargo downloads it, from the index's `dl`.
    async crateArchive(name: string, version: string): Promise<Buffer | undefined> {
        return (await this.http.bytes(`https://static.crates.io/crates/${name}/${name}-${version}.crate`))?.body;
    }

    async crateOwners(name: string): Promise<CrateOwner[]> {
        const url = `https://crates.io/api/v1/crates/${name}/owners`;
        return (await this.http.json<{ users: CrateOwner[] }>(url))?.users ?? [];
    }

    async crateDependents(name: string): Promise<{ crate: string; repository: string | null }[]> {
        const found: { crate: string; repository: string | null }[] = [];
        for (let page = 1; ; page++) {
            const url = `https://crates.io/api/v1/crates/${name}/reverse_dependencies?per_page=100&page=${page}`;
            const { versions, meta } = (await this.http.json<{
                versions: { crate: string; repository: string | null }[];
                meta: { total: number };
            }>(url)) ?? { versions: [], meta: { total: 0 } };
            found.push(...versions.map(({ crate, repository }) => ({ crate, repository })));
            if (versions.length === 0 || page * 100 >= meta.total) {
                return found;
            }
        }
    }

    async goModule(path: string): Promise<GoModule | undefined> {
        return this.http.json(`https://pkg.go.dev/v1/module/${path}?licenses=true`);
    }

    async goVersions(path: string): Promise<GoVersion[]> {
        const versions = await this.pages((token) => {
            return this.http.json<Page<GoVersion>>(`https://pkg.go.dev/v1/versions/${path}${token}`);
        });
        return versions.filter((version) => version.modulePath === path);
    }

    async goDependents(path: string, except: string): Promise<string[]> {
        const packages = await this.pages(async (token) => {
            const url = `https://pkg.go.dev/v1/imported-by/${path}${token}`;
            return (await this.http.json<{ importedBy: Page<string> }>(url))?.importedBy;
        });
        const modules = new Set<string>();
        for (const name of packages.filter((name) => !name.startsWith(except))) {
            if (![...modules].some((module) => name === module || name.startsWith(`${module}/`))) {
                const found = await this.http.json<{ modulePath: string }>(`https://pkg.go.dev/v1/package/${name}`);
                modules.add(found?.modulePath ?? name);
            }
        }
        return [...modules];
    }

    async goMod(path: string, version: string): Promise<string | undefined> {
        return this.http.text(`https://proxy.golang.org/${escaped(path)}/@v/${escaped(version)}.mod`);
    }

    // The packages that import the module's root package, as pkg.go.dev counts them.
    async goImporters(path: string): Promise<number | undefined> {
        const url = `https://pkg.go.dev/v1/imported-by/${path}?limit=1`;
        return (await this.http.json<{ importedBy: { total: number } }>(url))?.importedBy.total;
    }

    async goArchive(path: string, version: string): Promise<Buffer | undefined> {
        return (await this.http.bytes(`https://proxy.golang.org/${escaped(path)}/@v/${escaped(version)}.zip`))?.body;
    }

    async goOrigin(path: string, version: string): Promise<Origin | undefined> {
        const url = `https://proxy.golang.org/${escaped(path)}/@v/${escaped(version)}.info`;
        return (await this.http.json<{ Origin?: Origin }>(url))?.Origin;
    }

    // Composer's own metadata, whose file has the tagged releases alone. A tag that isn't a semantic version is left
    // out, since a listing's versions are compared across the registries.
    async packageVersions(name: string): Promise<PackageVersion[] | undefined> {
        const answer = await this.http.json<{ packages: Record<string, Partial<ComposerVersion>[]> }>(
            `https://repo.packagist.org/p2/${name}.json`,
        );
        return (
            answer &&
            expanded(answer.packages[name] ?? []).flatMap((found) => {
                const version = semver.valid(found.version);
                return version
                    ? [
                          {
                              version,
                              published: found['published-time'] ?? found.time,
                              requires: found.require ?? {},
                              licenses: found.license ?? [],
                              source: found.source ?? undefined,
                              abandoned: Boolean(found.abandoned),
                          },
                      ]
                    : [];
            })
        );
    }

    // The installs of the last 30 days.
    async packageDownloads(name: string): Promise<number | undefined> {
        const url = `https://packagist.org/packages/${name}/stats.json`;
        return (await this.http.json<{ downloads: { monthly: number } }>(url))?.downloads.monthly;
    }

    async packageDependents(name: string): Promise<string[]> {
        const found: string[] = [];
        let next: string | undefined =
            `https://packagist.org/packages/${name}/dependents.json?order_by=none&requires=require`;
        while (next) {
            const page: { packages: { name: string }[]; next?: string } | undefined = await this.http.json(next);
            found.push(...(page?.packages ?? []).map(({ name }) => name));
            next = page?.next;
        }
        return found;
    }

    async repository(slug: string): Promise<Repository | undefined> {
        return this.http.json(`https://api.github.com/repos/${slug}`);
    }

    // At the default branch, or at `ref`.
    async repositoryFile(slug: string, path: string, ref?: string): Promise<string | undefined> {
        return this.http.text(
            `https://api.github.com/repos/${slug}/contents/${path}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`,
            'application/vnd.github.raw+json',
        );
    }

    // The commit at the tip of the default branch.
    async headCommit(slug: string): Promise<string | undefined> {
        return this.http.text(`https://api.github.com/repos/${slug}/commits/HEAD`, 'application/vnd.github.sha');
    }

    // The README that GitHub shows on the repository's page, at its default branch.
    async repositoryReadme(slug: string): Promise<string | undefined> {
        return this.http.text(`https://api.github.com/repos/${slug}/readme`, 'application/vnd.github.raw+json');
    }

    // The account's picture at 256 pixels, a PNG or a JPEG, from its profile's URL.
    async avatar(login: string): Promise<{ body: Buffer; type: string } | undefined> {
        const user = await this.http.json<{ avatar_url: string }>(`https://api.github.com/users/${login}`);
        return user && this.http.bytes(`${user.avatar_url}${user.avatar_url.includes('?') ? '&' : '?'}s=256`);
    }

    // GitHub answers 204 for a public member and 404 for anyone else, or for a login that isn't an organization.
    async isPublicMember(organization: string, login: string): Promise<boolean> {
        const url = `https://api.github.com/orgs/${organization}/public_members/${login}`;
        return (await this.http.text(url)) !== undefined;
    }

    async isPublic(url: string): Promise<boolean> {
        const slug = githubSlug(url);
        return slug && url.split('/').length === 5
            ? (await this.repository(slug))?.private === false
            : this.http.isPublic(url);
    }

    private async pages<T>(read: (token: string) => Promise<Page<T> | undefined>): Promise<T[]> {
        const items: T[] = [];
        let token = '';
        do {
            const page = await read(token);
            items.push(...(page?.items ?? []));
            token = page?.nextPageToken ? `?token=${encodeURIComponent(page.nextPageToken)}` : '';
        } while (token);
        return items;
    }
}

// Packagist writes each version as what changed since the one before it, as composer/metadata-minifier reads it.
function expanded(versions: Partial<ComposerVersion>[]): ComposerVersion[] {
    let known: Record<string, unknown> = {};
    return versions.map((changes) => {
        known = Object.fromEntries(Object.entries({ ...known, ...changes }).filter(([, value]) => value !== '__unset'));
        return known as unknown as ComposerVersion;
    });
}

export function latest<T extends { version: string }>(
    versions: T[],
    withdrawn: (version: T) => boolean,
): T | undefined {
    const kept = versions
        .filter((version) => !withdrawn(version))
        .sort((one, other) => semver.rcompare(one.version, other.version));
    return kept.find((version) => semver.prerelease(version.version) === null) ?? kept[0];
}

export function githubSlug(url: string): string | undefined {
    const slug = /^https:\/\/github\.com\/([A-Za-z0-9-]+\/[\w.-]+?)(?:\.git)?(?:\/|$)/.exec(url)?.[1];
    // In a request's path, a dot segment would reach another endpoint.
    return slug && !/\/\.{1,2}$/.test(slug) ? slug : undefined;
}

function indexPath(name: string): string {
    const lower = name.toLowerCase();
    if (lower.length < 3) {
        return `${lower.length}/${lower}`;
    }
    return lower.length === 3 ? `3/${lower[0]}/${lower}` : `${lower.slice(0, 2)}/${lower.slice(2, 4)}/${lower}`;
}

// The module proxy's paths write a capital as `!` and its small letter.
function escaped(path: string): string {
    return path.replaceAll(/[A-Z]/g, (letter) => `!${letter.toLowerCase()}`);
}
