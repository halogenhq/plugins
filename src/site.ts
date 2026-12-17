// What the directory's site shows of each listing, from the listing, the registries' facts, the nightly check's
// results and the advisories. A fact that no input holds is "not checked", never a pass.
import semver from 'semver';

import { cargoRange, RENDERERS, type RendererId } from './compatibility.ts';
import type { Facts } from './facts.ts';
import { packagesOf, type Edition } from './names.ts';
import type { Advisory, BuiltIn, Listing, ListingType } from './toml.ts';

export const RENDERER_NAMES: Record<RendererId, string> = { react: 'React' };
export const EDITION_NAMES: Record<Edition, string> = { rust: 'Rust', go: 'Go' };
export const CATEGORY_NAMES: Record<string, string> = {
    fields: 'Fields',
    'columns-and-entries': 'Columns and entries',
    filters: 'Filters',
    actions: 'Actions',
    'widgets-and-charts': 'Widgets and charts',
    'pages-and-views': 'Pages and views',
    'auth-and-access': 'Auth and access',
    'content-and-media': 'Content and media',
    localization: 'Localization',
    operations: 'Operations',
    integrations: 'Integrations',
    'developer-tools': 'Developer tools',
};
export const TYPE_NAMES: Record<ListingType, string> = {
    plugin: 'Plugin',
    theme: 'Theme',
    'icon-set': 'Icon set',
    kit: 'Kit',
};

// The facets that the site's search filters by, with their values as each entry's page states them for Pagefind.
export function facetsOf(view: ListingView): Record<string, string[]> {
    const { listing, editions } = view;
    return {
        edition: editions.map(({ edition }) => EDITION_NAMES[edition]),
        renderer: [...new Set(editions.flatMap(({ renderers }) => renderers))].map((id) => RENDERER_NAMES[id]),
        kind: [TYPE_NAMES[listing.type]],
        category: (listing.categories ?? []).map((category) => CATEGORY_NAMES[category] ?? category),
        pricing: [listing.price.model === 'paid' ? 'Paid' : 'Free'],
    };
}

// Core's features run on every edition that documents them and on every renderer.
export function builtInFacets(feature: BuiltIn): Record<string, string[]> {
    return {
        edition: feature.editions.map((edition) => EDITION_NAMES[edition]),
        renderer: Object.values(RENDERER_NAMES),
        kind: ['Built in'],
        category: feature.categories.map((category) => CATEGORY_NAMES[category] ?? category),
        pricing: ['Free'],
    };
}

export const FACETS = {
    edition: Object.values(EDITION_NAMES),
    renderer: Object.values(RENDERER_NAMES),
    kind: [...Object.values(TYPE_NAMES), 'Built in'],
    category: Object.values(CATEGORY_NAMES),
    pricing: ['Free', 'Paid'],
};

// A release of Halogen in one edition.
export interface HalogenRelease {
    version: string;
    published: string | undefined;
}

export type HalogenReleases = Record<Edition, HalogenRelease[]>;

// `checks.json`, which the nightly check writes to the `facts` branch: for each listing and edition, the version that
// it checked, and its result on each Halogen release and renderer.
export type Checks = Record<string, Partial<Record<Edition, EditionCheck>>>;

export interface EditionCheck {
    version: string;
    halogen: Record<string, Partial<Record<RendererId, 'passed' | 'failed'>>>;
}

export type Support = 'passed' | 'failed' | 'declared';

export interface EditionView {
    edition: Edition;
    package: string;
    install: string;
    latest: string | null;
    level?: 'partial';
    notes?: string;
    licenses: string[];
    provenance: boolean;
    // Each Halogen release that the latest version was checked on, or that its requirement allows.
    releases: { halogen: string; support: Support }[];
    // Whether the nightly check ran on its latest version.
    checked: boolean;
    // The renderers that it passed on, on the newest Halogen release that it was checked on.
    renderers: RendererId[];
}

export type Status = 'met' | 'missed' | 'not checked';

export interface ListingView {
    listing: Listing;
    editions: EditionView[];
    badges: string[];
    labels: string[];
    health: { criterion: string; status: Status }[];
    score: number;
    advisories: Advisory[];
}

export function listingView(
    listing: Listing,
    facts: Facts | undefined,
    checks: Checks[string] | undefined,
    halogen: HalogenReleases,
    advisories: Advisory[],
): ListingView {
    const editions = packagesOf(listing).map(({ edition, name }) =>
        editionView(listing, edition, name, facts, checks?.[edition], halogen),
    );
    const own = advisories.filter((advisory) => advisory.plugin === listing.id);
    const open = own.filter((advisory) =>
        editions.some(
            ({ edition, latest }) =>
                latest !== null && (advisory.editions ?? [edition]).includes(edition) && affects(advisory, latest),
        ),
    );
    const checked = editions.filter((view) => view.checked);
    const latestMinor = newestMinor(halogen);
    const passedOnLatest = checked.some(({ releases }) =>
        releases.some(({ halogen, support }) => support === 'passed' && minorOf(halogen) === latestMinor),
    );
    const failed = checked.some(({ releases }) => releases.some(({ support }) => support === 'failed'));
    const renderers = new Set(checked.flatMap((view) => view.renderers));
    const released = releasedSince(editions, facts, halogen);

    const health: ListingView['health'] = [
        {
            criterion: `Checked on Halogen ${latestMinor ?? 'x.y'}`,
            status: checked.length === 0 ? 'not checked' : passedOnLatest ? 'met' : 'missed',
        },
        {
            criterion: 'Passes conformance on each renderer that it has components for',
            status: checked.length === 0 ? 'not checked' : failed ? 'missed' : 'met',
        },
        { criterion: 'Its docs build', status: 'not checked' },
        { criterion: 'No advisory on its latest release', status: open.length > 0 ? 'missed' : 'met' },
        {
            criterion: 'A release since Halogen’s latest minor',
            status: released === undefined ? 'not checked' : released ? 'met' : 'missed',
        },
        {
            criterion: 'Components on every renderer',
            status:
                checked.length === 0
                    ? 'not checked'
                    : Object.keys(RENDERERS).every((renderer) => renderers.has(renderer as RendererId))
                      ? 'met'
                      : 'missed',
        },
        { criterion: 'Catalogs beyond English', status: 'not checked' },
        { criterion: 'Tests on more than one database engine', status: 'not checked' },
    ];

    const badges = [
        ...(isOfficial(listing, facts) ? ['Official'] : []),
        ...(passedOnLatest && latestMinor ? [`Checked on Halogen ${latestMinor}`] : []),
        ...editions.map(({ edition }) => EDITION_NAMES[edition]),
        ...[...renderers].map((renderer) => RENDERER_NAMES[renderer]),
        ...(editions.some(({ provenance }) => provenance) ? ['Provenance'] : []),
    ];
    const labels = [
        ...(listing.abandoned ? ['Abandoned'] : []),
        ...(facts?.archived ? ['Archived'] : []),
        ...(isYanked(facts) ? ['Yanked'] : []),
        ...(open.length > 0 ? ['Advisory'] : []),
        ...(isUnmaintained(editions, facts, halogen) ? ['Possibly unmaintained'] : []),
    ];
    return {
        listing,
        editions,
        badges,
        labels,
        health,
        score: health.filter(({ status }) => status === 'met').length,
        advisories: own,
    };
}

function editionView(
    listing: Listing,
    edition: Edition,
    name: string,
    facts: Facts | undefined,
    check: EditionCheck | undefined,
    halogen: HalogenReleases,
): EditionView {
    const own = listing.editions[edition];
    const found = edition === 'rust' ? facts?.rust : facts?.go;
    const latest = found?.latest ?? null;
    const requirement = found?.versions.find(({ version }) => version === latest)?.halogen ?? null;
    const declared = requirement ? declaredReleases(edition, requirement, halogen[edition]) : [];
    const checked = check && check.version === latest ? check : undefined;
    const results = Object.entries(checked?.halogen ?? {});
    const releases = [
        ...results.map(([version, renderers]) => ({
            halogen: version,
            support: (Object.values(renderers).includes('failed') ? 'failed' : 'passed') as Support,
        })),
        ...declared
            .filter((version) => !checked?.halogen[version])
            .map((version) => ({ halogen: version, support: 'declared' as const })),
    ].sort((one, other) => semver.compare(one.halogen, other.halogen));
    const newest = results.toSorted(([one], [other]) => semver.rcompare(one, other))[0];
    return {
        edition,
        package: name,
        install: edition === 'rust' ? `cargo add ${name}` : `go get ${name}`,
        latest,
        ...(own?.level && { level: own.level }),
        ...(own?.notes && { notes: own.notes }),
        licenses: edition === 'rust' ? (facts?.rust?.license ? [facts.rust.license] : []) : (facts?.go?.licenses ?? []),
        provenance: edition === 'rust' && facts?.rust?.trusted_publishing === true,
        releases,
        checked: checked !== undefined,
        renderers: newest
            ? (Object.entries(newest[1]) as [RendererId, string][])
                  .filter(([, result]) => result === 'passed')
                  .map(([renderer]) => renderer)
            : [],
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

export function affects(advisory: Advisory, version: string): boolean {
    return advisory.affected.some(
        ({ introduced, fixed }) =>
            (!introduced || semver.gte(version, introduced)) && (!fixed || semver.lt(version, fixed)),
    );
}

function minorOf(version: string): string {
    return `${semver.major(version)}.${semver.minor(version)}`;
}

function newestMinor(halogen: HalogenReleases): string | undefined {
    const versions = [...halogen.rust, ...halogen.go].map(({ version }) => version);
    const newest = versions.toSorted(semver.rcompare)[0];
    return newest && minorOf(newest);
}

// The first release of each of Halogen's minors, newest first.
function minorsByDate(halogen: HalogenReleases): { minor: string; published: number }[] {
    const first = new Map<string, number>();
    for (const { version, published } of [...halogen.rust, ...halogen.go]) {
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

function lastRelease(editions: EditionView[], facts: Facts | undefined): number | undefined {
    const dates = editions.flatMap(({ edition, latest }) => {
        const versions = edition === 'rust' ? facts?.rust?.versions : facts?.go?.versions;
        const published = versions?.find(({ version }) => version === latest)?.published;
        return published ? [Date.parse(published)] : [];
    });
    return dates.length > 0 ? Math.max(...dates) : undefined;
}

function releasedSince(editions: EditionView[], facts: Facts | undefined, halogen: HalogenReleases) {
    const last = lastRelease(editions, facts);
    const [newest] = minorsByDate(halogen);
    return last === undefined || !newest ? undefined : last >= newest.published;
}

// No release across two of Halogen's minors.
function isUnmaintained(editions: EditionView[], facts: Facts | undefined, halogen: HalogenReleases): boolean {
    const last = lastRelease(editions, facts);
    const minors = minorsByDate(halogen);
    return last !== undefined && minors.length >= 2 && last < minors[1]!.published;
}

// The newest release of an edition is yanked or retracted.
function isYanked(facts: Facts | undefined): boolean {
    const newest = <T extends { version: string }>(versions: T[] = []) =>
        versions.toSorted((one, other) => semver.rcompare(one.version, other.version))[0];
    return newest(facts?.rust?.versions)?.yanked === true || newest(facts?.go?.versions)?.retracted === true;
}

// Packages that the project's own account owns, on crates.io or under its module paths.
function isOfficial(listing: Listing, facts: Facts | undefined): boolean {
    const crate =
        !listing.editions.rust || (facts?.rust?.owners ?? []).some((owner) => /^(github:)?halogenhq\b/.test(owner));
    const { go } = listing.editions;
    const module = !go || ('module' in go && /^(halogenhq\.dev|github\.com\/halogenhq)\//.test(go.module));
    return crate && module;
}
