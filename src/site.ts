// What the directory's site shows of each listing, from the listing, the registries' facts, the nightly check's
// results and the advisories. A fact that no input holds is "not checked", never a pass.
import semver from 'semver';

import { affects } from './advisories.ts';
import { declaredReleases, RENDERERS, type HalogenReleases, type RendererId } from './compatibility.ts';
import type { Facts } from './facts.ts';
import { packagesOf, type Edition } from './names.ts';
import { isOfficial, labelsOf, lastRelease, minorOf, minorsByDate, type IndexEdition, type Label } from './publish.ts';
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
    const released = releasedSince(facts, halogen);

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
        ...(isOfficial(listing, facts?.rust?.owners ?? []) ? ['Official'] : []),
        ...(passedOnLatest && latestMinor ? [`Checked on Halogen ${latestMinor}`] : []),
        ...editions.map(({ edition }) => EDITION_NAMES[edition]),
        ...[...renderers].map((renderer) => RENDERER_NAMES[renderer]),
        ...(editions.some(({ provenance }) => provenance) ? ['Provenance'] : []),
    ];
    const labels = labelsOf(listing, facts?.archived === true, releasesOf(facts), halogen, advisories).map(
        (label) => LABEL_NAMES[label],
    );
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

const LABEL_NAMES: Record<Label, string> = {
    abandoned: 'Abandoned',
    archived: 'Archived',
    yanked: 'Yanked',
    advisory: 'Advisory',
    unmaintained: 'Possibly unmaintained',
};

// Each edition's releases, in the publisher's terms.
function releasesOf(facts: Facts | undefined): [Edition, Pick<IndexEdition, 'latest' | 'releases'>][] {
    const crate = facts?.rust;
    const module = facts?.go;
    return [
        ...(crate
            ? [
                  [
                      'rust',
                      {
                          latest: crate.latest,
                          releases: crate.versions.map(({ yanked, ...release }) => ({ ...release, withdrawn: yanked })),
                      },
                  ] as [Edition, Pick<IndexEdition, 'latest' | 'releases'>],
              ]
            : []),
        ...(module
            ? [
                  [
                      'go',
                      {
                          latest: module.latest,
                          releases: module.versions.map(({ retracted, ...release }) => ({
                              ...release,
                              withdrawn: retracted,
                          })),
                      },
                  ] as [Edition, Pick<IndexEdition, 'latest' | 'releases'>],
              ]
            : []),
    ];
}

function newestMinor(halogen: HalogenReleases): string | undefined {
    const versions = [...halogen.rust, ...halogen.go].map(({ version }) => version);
    const newest = versions.toSorted(semver.rcompare)[0];
    return newest && minorOf(newest);
}

function releasedSince(facts: Facts | undefined, halogen: HalogenReleases) {
    const last = lastRelease(releasesOf(facts).map(([, releases]) => releases));
    const [newest] = minorsByDate(halogen);
    return last === undefined || !newest ? undefined : last >= newest.published;
}
