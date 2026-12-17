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
}

export interface Repository {
    full_name: string;
    private: boolean;
    archived: boolean;
    owner: { login: string };
    license?: { spdx_id: string } | null;
}

interface IndexLine {
    vers: string;
    yanked: boolean;
    pubtime?: string;
    deps: { name: string; package?: string; req: string; kind?: string }[];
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

    async crateDownloads(name: string): Promise<number | undefined> {
        const url = `https://crates.io/api/v1/crates/${name}?include=`;
        return (await this.http.json<{ crate: { downloads: number } }>(url))?.crate.downloads;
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

    async goOrigin(path: string, version: string): Promise<Origin | undefined> {
        const url = `https://proxy.golang.org/${escaped(path)}/@v/${escaped(version)}.info`;
        return (await this.http.json<{ Origin?: Origin }>(url))?.Origin;
    }

    async repository(slug: string): Promise<Repository | undefined> {
        return this.http.json(`https://api.github.com/repos/${slug}`);
    }

    async repositoryFile(slug: string, path: string): Promise<string | undefined> {
        return this.http.text(
            `https://api.github.com/repos/${slug}/contents/${path}`,
            'application/vnd.github.raw+json',
        );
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
