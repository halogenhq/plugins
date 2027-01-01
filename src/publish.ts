// The bundle that halogenhq.dev builds the directory from, published on the `directory` branch. A source that fails
// keeps what the last bundle had of it, so that an outage never empties a page.
import { gunzipSync } from 'node:zlib';

import { unzipSync } from 'fflate';
import { parseTar } from 'nanotar';
import semver from 'semver';
import { parse } from 'smol-toml';

import { affects } from './advisories.ts';
import type { HalogenReleases } from './compatibility.ts';
import { mediaOf, type Directory } from './directory.ts';
import {
    crateFacts,
    moduleFacts,
    packageFacts,
    type CrateFacts,
    type ModuleFacts,
    type PackageFacts,
} from './facts.ts';
import type { Files } from './files.ts';
import { sizeOf } from './image.ts';
import { LANGUAGES, nameOf, type Language } from './names.ts';
import { githubSlug, type Registries } from './registries.ts';
import { directorySchema, problemsOf, schemas } from './schemas.ts';
import type { Advisory, Author, BuiltIn, ComposerPackage, Crate, Listing, Module, Starter } from './toml.ts';

export interface Count {
    value: number | null;
    as_of: string | null;
}

export interface Image {
    light: string;
    dark: string;
    width: number;
    height: number;
    alt: string;
    caption?: string;
    name?: string;
    viewport?: 'desktop' | 'phone';
}

export interface Release {
    version: string;
    published: string | null;
    halogen: string | null;
    withdrawn: boolean;
}

export interface Check {
    version: string;
    halogen: string;
    laravel: string;
    renderers: string[];
    results: Record<string, 'passed' | 'failed'>;
    run: string;
    checked_at: string;
}

// `checks.json`: every run of the directory's check, by listing and language.
export type Checks = Record<string, Partial<Record<Language, Check[]>>>;

export interface Readme {
    path: string;
    links: string | null;
    images: string | null;
}

export interface IndexLanguage {
    kind: 'crate' | 'module' | 'package' | 'starter';
    package: string;
    install: string | null;
    registry: { name: string; url: string } | null;
    api_docs: { name: string; url: string } | null;
    level?: 'partial';
    notes?: string;
    public: boolean;
    latest: string | null;
    releases: Release[];
    usage: Count;
    licence: string | null;
    readme: Readme | null;
    checks: Check[];
}

export type Label = 'abandoned' | 'archived' | 'yanked' | 'advisory' | 'unmaintained';

export interface IndexListing {
    id: string;
    type: Listing['type'];
    name: string;
    description: string;
    categories: string[];
    authors: string[];
    official: boolean;
    repository: string;
    docs: string;
    licence: string | null;
    price: Listing['price'];
    stars: Count;
    listed: string;
    cover: Image;
    screenshots: Image[];
    languages: Partial<Record<Language, IndexLanguage>>;
    changelog: string | null;
    disclosures: Listing['disclosures'];
    theme?: { contract: number };
    labels: Label[];
    abandoned?: true;
    successor?: string;
}

export interface IndexAuthor {
    login: string;
    name: string;
    bio: string;
    links: { label: string; url: string }[];
    avatar: string | null;
}

const VERSION = 2;

export interface Index {
    version: typeof VERSION;
    generated_at: string;
    listings: IndexListing[];
    authors: IndexAuthor[];
    built_in: BuiltIn[];
    advisories: Advisory[];
}

export interface Sources {
    directory: Directory;
    files: Files;
    advisories: Advisory[];
    builtIns: BuiltIn[];
    checks: Checks;
    halogen: HalogenReleases;
    // The day that a listing reached `main`.
    listed(id: string): string | undefined;
    // The last bundle, by path.
    previous: Map<string, Buffer>;
    now: Date;
}

export interface Bundle {
    files: Map<string, Buffer>;
    warnings: string[];
}

export async function publish(sources: Sources, registries: Registries): Promise<Bundle> {
    return new Publisher(sources, registries).publish();
}

// Where each language's packages are, and how an application installs one.
const PACKAGES: Record<Language, (name: string) => Pick<IndexLanguage, 'kind' | 'install' | 'registry' | 'api_docs'>> =
    {
        rust: (name) => ({
            kind: 'crate',
            install: `cargo add ${name}`,
            registry: { name: 'crates.io', url: `https://crates.io/crates/${name}` },
            api_docs: { name: 'docs.rs', url: `https://docs.rs/${name}` },
        }),
        go: (name) => ({
            kind: 'module',
            install: `go get ${name}`,
            registry: { name: 'pkg.go.dev', url: `https://pkg.go.dev/${name}` },
            api_docs: null,
        }),
        php: (name) => ({
            kind: 'package',
            install: `composer require ${name}`,
            registry: { name: 'Packagist', url: `https://packagist.org/packages/${name}` },
            api_docs: null,
        }),
    };

// A release's state, from a registry or from the last bundle.
type Releases = Pick<IndexLanguage, 'latest' | 'releases'>;

class Publisher {
    private readonly sources: Sources;
    private readonly registries: Registries;
    private readonly files = new Map<string, Buffer>();
    private readonly warnings: string[] = [];
    private readonly before: Index | undefined;
    private readonly today: string;

    constructor(sources: Sources, registries: Registries) {
        this.sources = sources;
        this.registries = registries;
        const previous = sources.previous.get('index.json');
        const before = previous && (JSON.parse(previous.toString('utf8')) as Index);
        // A bundle of another format has its values under other keys, so none of them is kept.
        this.before = before?.version === VERSION ? before : undefined;
        this.today = sources.now.toISOString().slice(0, 10);
    }

    async publish(): Promise<Bundle> {
        const { directory, advisories, builtIns } = this.sources;
        const listings: IndexListing[] = [];
        for (const listing of [...directory.listings.values()].sort((one, other) => one.id.localeCompare(other.id))) {
            listings.push(await this.listing(listing));
        }
        const authors: IndexAuthor[] = [];
        for (const author of [...directory.authors.values()].sort((one, other) =>
            one.login.localeCompare(other.login),
        )) {
            authors.push(await this.author(author));
        }
        const ids = new Set(listings.map(({ id }) => id));
        const checks = Object.fromEntries(Object.entries(this.sources.checks).filter(([id]) => ids.has(id)));
        this.json('checks.json', checks);
        this.json('index.schema.json', directorySchema);

        const index: Index = {
            version: VERSION,
            generated_at: this.sources.now.toISOString().replace(/\.\d+Z$/, 'Z'),
            listings,
            authors,
            built_in: builtIns,
            advisories,
        };
        const problems = problemsOf(schemas.directory, index);
        if (problems.length > 0) {
            throw new Error(`index.json doesn't match its schema: ${problems.join('; ')}`);
        }
        // Without any change, the bundle keeps its date, so that the branch gets no commit.
        if (this.before && this.unchanged({ ...index, generated_at: this.before.generated_at })) {
            index.generated_at = this.before.generated_at;
        }
        this.json('index.json', index);
        return { files: this.files, warnings: this.warnings };
    }

    private unchanged(index: Index): boolean {
        const files = new Map(this.files).set('index.json', serialize(index));
        const { previous } = this.sources;
        return files.size === previous.size && [...files].every(([path, body]) => previous.get(path)?.equals(body));
    }

    private async listing(listing: Listing): Promise<IndexListing> {
        const before = this.before?.listings.find(({ id }) => id === listing.id);
        const slug = githubSlug(listing.repository);
        const repository = slug
            ? await this.attempt(`${slug}'s stars`, () => this.registries.repository(slug))
            : { ok: true as const, value: undefined };
        const languages: Partial<Record<Language, IndexLanguage>> = {};
        const refs: string[] = [];
        const owners: string[] = [];
        let kept = false;
        for (const language of LANGUAGES) {
            const own = listing.languages[language];
            if (own) {
                const built = await this.inLanguage(listing, language, own, before?.languages[language]);
                languages[language] = built.entry;
                refs.push(...(built.ref ? [built.ref] : []));
                owners.push(...(built.owners ?? []));
                kept ||= built.kept === true;
            }
        }
        const states = Object.entries(languages) as [Language, Releases][];
        const archived = repository.ok ? repository.value?.archived === true : before?.labels.includes('archived');
        return {
            id: listing.id,
            type: listing.type,
            name: listing.name,
            description: listing.description,
            categories: listing.categories ?? [],
            authors: listing.authors,
            // A crate's owners that the registry didn't give leave the badge as it was.
            official: kept ? (before?.official ?? false) : isOfficial(listing, owners),
            repository: listing.repository,
            docs: listing.docs,
            licence: Object.values(languages).find(({ licence }) => licence)?.licence ?? null,
            price: listing.price,
            stars: repository.ok
                ? { value: repository.value?.stargazers_count ?? null, as_of: this.today }
                : (before?.stars ?? { value: null, as_of: null }),
            listed: this.sources.listed(listing.id) ?? before?.listed ?? this.today,
            ...this.media(listing),
            languages,
            changelog: await this.changelog(listing, slug, refs[0], before),
            disclosures: listing.disclosures,
            ...(listing.theme && { theme: listing.theme }),
            labels: labelsOf(listing, archived ?? false, states, this.sources.halogen, this.sources.advisories),
            ...(listing.abandoned && { abandoned: true as const }),
            ...(listing.successor && { successor: listing.successor }),
        };
    }

    // Copies the cover and the screenshots, which the website shows by these paths.
    private media(listing: Listing): Pick<IndexListing, 'cover' | 'screenshots'> {
        const source = (path: string) => this.sources.files.get(`listings/${listing.id}/${path}`);
        for (const path of mediaOf(listing, (path) => source(path) !== undefined).keys()) {
            const file = source(path);
            if (file) {
                this.files.set(`media/${listing.id}/${path}`, file.read());
            }
        }
        const image = (path: string) => {
            const [light, dark] = [`media/${listing.id}/${path}-light.webp`, `media/${listing.id}/${path}-dark.webp`];
            const { width, height } = sizeOf(this.files.get(light)!)!;
            return { light, dark: this.files.has(dark) ? dark : light, width, height };
        };
        const first = listing.screenshots.find(({ viewport }) => viewport === 'desktop')!;
        return {
            cover: listing.cover
                ? { ...image('cover'), alt: listing.cover.alt }
                : { ...image(`screenshots/${first.name}`), alt: first.alt },
            screenshots: listing.screenshots.map(({ name, viewport, alt, caption }) => ({
                ...image(`screenshots/${name}`),
                alt,
                ...(caption && { caption }),
                name,
                viewport,
            })),
        };
    }

    private async inLanguage(
        listing: Listing,
        language: Language,
        own: Crate | Module | ComposerPackage | Starter,
        before: IndexLanguage | undefined,
    ): Promise<{ entry: IndexLanguage; ref?: string; owners?: string[]; kept?: true }> {
        const shared = {
            ...(own.level && { level: own.level }),
            ...(own.notes && { notes: own.notes }),
        };
        if ('starter' in own) {
            return { entry: { ...(await this.starter(listing, language, own.starter, before)), ...shared } };
        }
        const name = nameOf(own);
        const facts = await this.attempt<CrateFacts | ModuleFacts | PackageFacts | null>(`${name}'s releases`, () =>
            ({ rust: crateFacts, go: moduleFacts, php: packageFacts })[language](this.registries, name),
        );
        const features = 'crate' in own && own.features ? ` --features ${own.features.join(',')}` : '';
        const base: IndexLanguage = {
            ...PACKAGES[language](name),
            ...(features && { install: `cargo add ${name}${features}` }),
            package: name,
            ...shared,
            public: false,
            latest: null,
            releases: [],
            usage: { value: null, as_of: null },
            licence: null,
            readme: null,
            checks: [],
        };
        if (!facts.ok) {
            // The release and its README stay what the last bundle had, and the checks are today's.
            this.keep(before?.readme?.path);
            const checks = checksOf(this.sources.checks[listing.id]?.[language] ?? [], before?.latest ?? null);
            return { entry: { ...base, ...before, ...shared, checks }, kept: true };
        }
        if (!facts.value) {
            return { entry: base };
        }
        const found = facts.value;
        const versions: Release[] = found.versions.map((found) => ({
            version: found.version,
            published: found.published,
            halogen: found.halogen,
            // Packagist drops a withdrawn version.
            withdrawn: 'yanked' in found ? found.yanked : 'retracted' in found && found.retracted,
        }));
        const latest = found.latest;
        const usage = await this.count(
            `${name}'s ${language === 'go' ? 'importers' : 'downloads'}`,
            {
                rust: () => this.registries.crateRecentDownloads(name),
                go: () => this.registries.goImporters(name),
                php: () => this.registries.packageDownloads(name),
            }[language],
            before?.usage,
        );
        const readme = latest ? await this.readme(listing.id, language, own, latest, before) : undefined;
        return {
            entry: {
                ...base,
                public: true,
                latest,
                releases: versions.sort((one, other) => compareVersions(other.version, one.version)),
                usage,
                licence: 'module' in found ? found.licenses.join(' AND ') || null : found.license,
                readme: readme?.readme ?? null,
                checks: checksOf(this.sources.checks[listing.id]?.[language] ?? [], latest),
            },
            ...(readme?.ref && { ref: readme.ref }),
            owners: 'crate' in found ? found.owners : [],
        };
    }

    // A kit's application: its repository on GitHub, with no registry and no release.
    private async starter(
        listing: Listing,
        language: Language,
        url: string,
        before: IndexLanguage | undefined,
    ): Promise<IndexLanguage> {
        const slug = githubSlug(url);
        const repository = slug ? await this.attempt(url, () => this.registries.repository(slug)) : undefined;
        const base: IndexLanguage = {
            kind: 'starter',
            package: url,
            install: null,
            registry: null,
            api_docs: null,
            public: false,
            latest: null,
            releases: [],
            usage: { value: null, as_of: null },
            licence: null,
            readme: null,
            checks: checksOf(this.sources.checks[listing.id]?.[language] ?? [], null),
        };
        if (!slug || !repository?.ok) {
            this.keep(before?.readme?.path);
            return { ...base, ...before, checks: base.checks };
        }
        if (!repository.value) {
            return base;
        }
        const path = `readmes/${listing.id}/${language}.md`;
        const markdown = await this.attempt(`${url}'s README`, () => this.registries.repositoryReadme(slug));
        if (markdown.ok && markdown.value !== undefined) {
            this.files.set(path, Buffer.from(markdown.value));
        } else if (!markdown.ok) {
            this.keep(before?.readme?.path);
        }
        const kept = markdown.ok ? markdown.value !== undefined : this.files.has(path);
        return {
            ...base,
            public: true,
            licence: repository.value.license?.spdx_id ?? null,
            readme: kept ? { path, ...bases(url, 'HEAD', '') } : null,
        };
    }

    // The README that the released package carries, and the commit it was released from.
    private async readme(
        id: string,
        language: Language,
        own: Crate | Module | ComposerPackage,
        version: string,
        before: IndexLanguage | undefined,
    ): Promise<{ readme?: Readme; ref?: string } | undefined> {
        const name = nameOf(own);
        const source = 'crate' in own ? own.source : undefined;
        const path = `readmes/${id}/${language}.md`;
        const found = await this.attempt(`${name} ${version}'s README`, async () => {
            if (language === 'rust') {
                const archive = await this.registries.crateArchive(name, version);
                const release = await this.registries.crateRelease(name, version);
                const read = archive && crateReadme(archive, name, version);
                return read && { ...read, repository: source ?? release?.repository ?? null };
            }
            if (language === 'php') {
                return this.composerReadme(name, version);
            }
            const archive = await this.registries.goArchive(name, version);
            const origin = await this.registries.goOrigin(name, version);
            const markdown = archive && moduleReadme(archive, name, version);
            return { markdown, ref: origin?.Hash, directory: origin?.Subdir ?? '', repository: origin?.URL ?? null };
        });
        if (!found.ok) {
            this.keep(before?.readme?.path);
            return before?.readme ? { readme: before.readme } : undefined;
        }
        const { markdown, ref: commit, directory, repository } = found.value ?? {};
        // The listing's repository has no commit of another one's.
        const ref = source ? undefined : commit;
        if (markdown === undefined) {
            return { ...(ref && { ref }) };
        }
        this.files.set(path, Buffer.from(markdown));
        return { readme: { path, ...bases(repository ?? null, commit, directory ?? '') }, ...(ref && { ref }) };
    }

    // Packagist's archive is the repository at the release's commit, with PHP's own README in `php/` when it has one.
    private async composerReadme(name: string, version: string) {
        const source = (await this.registries.packageVersions(name))?.find(
            (found) => found.version === version,
        )?.source;
        const slug = source && githubSlug(source.url);
        if (!slug) {
            return undefined;
        }
        const own = await this.registries.repositoryFile(slug, 'php/README.md', source.reference);
        const markdown = own ?? (await this.registries.repositoryFile(slug, 'README.md', source.reference));
        const directory = own === undefined ? '' : 'php';
        return { markdown, ref: source.reference, directory, repository: source.url };
    }

    // The repository's CHANGELOG.md at the commit of the latest release, or at its default branch.
    private async changelog(
        listing: Listing,
        slug: string | undefined,
        ref: string | undefined,
        before: IndexListing | undefined,
    ): Promise<string | null> {
        const path = `changelogs/${listing.id}.md`;
        const found = slug
            ? await this.attempt(`${slug}'s changelog`, () => this.registries.repositoryFile(slug, 'CHANGELOG.md', ref))
            : { ok: true as const, value: undefined };
        if (!found.ok) {
            this.keep(before?.changelog ?? undefined);
            return before?.changelog ?? null;
        }
        if (found.value === undefined) {
            return null;
        }
        this.files.set(path, Buffer.from(found.value));
        return path;
    }

    private async author(author: Author): Promise<IndexAuthor> {
        const own = this.sources.files.get(`authors/${author.login}/avatar.webp`);
        const before = this.before?.authors.find(({ login }) => login === author.login);
        let avatar: string | null = null;
        if (own) {
            avatar = `authors/${author.login}/avatar.webp`;
            this.files.set(avatar, own.read());
        } else {
            const found = await this.attempt(`@${author.login}'s avatar`, () => this.registries.avatar(author.login));
            if (found.ok && found.value) {
                avatar = `authors/${author.login}/avatar.${found.value.type.includes('jpeg') ? 'jpg' : 'png'}`;
                this.files.set(avatar, found.value.body);
            } else if (!found.ok && before?.avatar) {
                avatar = before.avatar;
                this.keep(avatar);
            }
        }
        return { login: author.login, name: author.name, bio: author.bio, links: author.links ?? [], avatar };
    }

    private async count(what: string, read: () => Promise<number | undefined>, before: Count | undefined) {
        const found = await this.attempt(what, read);
        return found.ok ? { value: found.value ?? null, as_of: this.today } : (before ?? { value: null, as_of: null });
    }

    private async attempt<T>(what: string, run: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
        try {
            return { ok: true, value: await run() };
        } catch (error) {
            this.warnings.push(
                `${what}: ${error instanceof Error ? error.message : String(error)}, so it keeps its last value`,
            );
            return { ok: false };
        }
    }

    // Carries a file of the last bundle over, for a source that failed.
    private keep(path: string | undefined): void {
        const file = path && this.sources.previous.get(path);
        if (path && file) {
            this.files.set(path, file);
        }
    }

    private json(path: string, value: unknown): void {
        this.files.set(path, serialize(value));
    }
}

function serialize(value: unknown): Buffer {
    return Buffer.from(`${JSON.stringify(value, undefined, 4)}\n`);
}

// What a relative link and image of a README resolve against, on GitHub at the commit it came from.
function bases(repository: string | null, ref: string | undefined, directory: string) {
    const slug = repository && githubSlug(repository);
    if (!slug || !ref) {
        return { links: null, images: null };
    }
    const path = directory ? `${directory.replace(/^\/|\/$/g, '')}/` : '';
    return {
        links: `https://github.com/${slug}/blob/${ref}/${path}`,
        images: `https://raw.githubusercontent.com/${slug}/${ref}/${path}`,
    };
}

// The README that Cargo packed, which `readme` names in the packed manifest, and the commit of
// `.cargo_vcs_info.json`.
export function crateReadme(
    archive: Buffer,
    name: string,
    version: string,
): { markdown?: string; ref?: string; directory: string } {
    const root = `${name}-${version}/`;
    // A copy, since nanotar reads the whole of the `ArrayBuffer` under a view, and Node pools small buffers.
    const tar = new Uint8Array(gunzipSync(archive));
    const files = new Map(
        parseTar(tar, { filter: ({ name: path }) => path.startsWith(root) }).map((file) => [
            file.name.slice(root.length),
            file,
        ]),
    );
    const manifest = files.get('Cargo.toml');
    const declared = manifest && (parse(manifest.text) as { package?: { readme?: string | boolean } }).package?.readme;
    const vcs = files.get('.cargo_vcs_info.json');
    const info = vcs ? (JSON.parse(vcs.text) as { git?: { sha1?: string }; path_in_vcs?: string }) : {};
    const path = typeof declared === 'string' ? declared : declared === false ? undefined : 'README.md';
    const readme = path ? files.get(path.replace(/^\.\//, '')) : undefined;
    return {
        ...(readme && { markdown: readme.text }),
        ...(info.git?.sha1 && { ref: info.git.sha1 }),
        directory: info.path_in_vcs ?? '',
    };
}

// The README at the root of the module's zip, as the proxy serves it.
export function moduleReadme(archive: Buffer, module: string, version: string): string | undefined {
    const path = `${module}@${version}/README.md`;
    const found = unzipSync(archive, { filter: ({ name }) => name === path })[path];
    return found && new TextDecoder().decode(found);
}

// The runs of the release, or of the newest one that was checked when the package has no release, newest Halogen
// first.
function checksOf(runs: Check[], latest: string | null): Check[] {
    const newest = runs.toSorted((one, other) => other.checked_at.localeCompare(one.checked_at))[0];
    const version = latest ?? newest?.version;
    return runs
        .filter((run) => run.version === version)
        .sort(
            (one, other) => compareVersions(other.halogen, one.halogen) || compareVersions(other.laravel, one.laravel),
        );
}

// A version of a registry, with or without its `v`, before anything else that isn't one.
function compareVersions(one: string, other: string): number {
    const [first, second] = [semver.valid(one), semver.valid(other)];
    if (first && second) {
        return semver.compare(first, second);
    }
    return first ? 1 : second ? -1 : one.localeCompare(other);
}

// Every crate has the `halogenhq` organization's team among its owners on crates.io, every module and starter is under
// the organization's paths, and every Composer package has its vendor, which Packagist keeps for its maintainers.
export function isOfficial(listing: Listing, owners: string[]): boolean {
    const ours = (path: string) => /^(https:\/\/)?(github\.com\/halogenhq|halogenhq\.dev)\//.test(path);
    const sources = LANGUAGES.flatMap((language) => listing.languages[language] ?? []);
    return (
        sources.length > 0 &&
        sources.every((own) =>
            'crate' in own
                ? owners.some((owner) => owner.startsWith('github:halogenhq:'))
                : 'package' in own
                  ? own.package.startsWith('halogen/')
                  : ours('module' in own ? own.module : own.starter),
        )
    );
}

export function labelsOf(
    listing: Listing,
    archived: boolean,
    languages: [Language, Releases][],
    halogen: HalogenReleases,
    advisories: Advisory[],
): Label[] {
    const open = advisories.some(
        (advisory) =>
            advisory.plugin === listing.id &&
            languages.some(
                ([language, { latest }]) =>
                    latest !== null &&
                    (advisory.languages ?? [language]).includes(language) &&
                    affects(advisory, latest),
            ),
    );
    const labels: Label[] = [];
    if (listing.abandoned) {
        labels.push('abandoned');
    }
    if (archived) {
        labels.push('archived');
    }
    if (languages.some(([, { releases }]) => newestOf(releases)?.withdrawn)) {
        labels.push('yanked');
    }
    if (open) {
        labels.push('advisory');
    }
    if (
        isUnmaintained(
            languages.map(([, releases]) => releases),
            halogen,
        )
    ) {
        labels.push('unmaintained');
    }
    return labels;
}

function newestOf(releases: Release[]): Release | undefined {
    return releases.toSorted((one, other) => compareVersions(other.version, one.version))[0];
}

function minorOf(version: string): string {
    return `${semver.major(version)}.${semver.minor(version)}`;
}

// The first release of each of Halogen's minors, newest first.
function minorsByDate(halogen: HalogenReleases): { minor: string; published: number }[] {
    const first = new Map<string, number>();
    for (const { version, published } of LANGUAGES.flatMap((language) => halogen[language])) {
        const at = published ? Date.parse(published) : Number.NaN;
        const minor = minorOf(version);
        if (!Number.isNaN(at) && at < (first.get(minor) ?? Infinity)) {
            first.set(minor, at);
        }
    }
    return [...first]
        .map(([minor, published]) => ({ minor, published }))
        .sort((one, other) => other.published - one.published);
}

// When the newest of the packages' latest releases came out.
function lastRelease(packages: Releases[]): number | undefined {
    const dates = packages.flatMap(({ latest, releases }) => {
        const published = releases.find(({ version }) => version === latest)?.published;
        return published ? [Date.parse(published)] : [];
    });
    return dates.length > 0 ? Math.max(...dates) : undefined;
}

// No release across two of Halogen's minors.
function isUnmaintained(packages: Releases[], halogen: HalogenReleases): boolean {
    const last = lastRelease(packages);
    const minors = minorsByDate(halogen);
    return last !== undefined && minors.length >= 2 && last < minors[1]!.published;
}
