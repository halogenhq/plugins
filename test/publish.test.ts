import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

import { zipSync } from 'fflate';
import { createTar } from 'nanotar';

import type { HalogenReleases } from '../src/compatibility.ts';
import { readDirectory } from '../src/directory.ts';
import type { Files } from '../src/files.ts';
import {
    crateReadme,
    isOfficial,
    labelsOf,
    moduleReadme,
    publish,
    type Check,
    type Index,
    type Sources,
} from '../src/publish.ts';
import { problemsOf, schemas } from '../src/schemas.ts';
import {
    authorFolder,
    exampleCover,
    exampleListing,
    GO,
    listingFolder,
    listingOf,
    mediaFile,
    missing,
    ok,
    PHP,
    PHP_COMMIT,
    published,
    registriesOf,
    webp,
    type Answer,
} from './support.ts';

const SHA = '53d28a48f31234c1588bcd827954f729360e2530';
const HASH = '9f0c2e7b51a4d8c3e6f1a2b3c4d5e6f708192a3b';
const CRATE = 'https://static.crates.io/crates/halogen-link-checker/halogen-link-checker-0.2.0.crate';
const ZIP = `https://proxy.golang.org/${GO}/@v/v0.2.1.zip`;
const REPOSITORY = 'https://api.github.com/repos/acme/halogen-link-checker';
const halogen: HalogenReleases = {
    rust: [
        { version: '0.3.0', published: '2026-11-01T00:00:00Z' },
        { version: '0.4.0', published: '2026-12-01T00:00:00Z' },
        { version: '0.4.1', published: '2026-12-15T00:00:00Z' },
    ],
    go: [],
    php: [],
};

function crateArchive(files: Record<string, string>, root = 'halogen-link-checker-0.2.0'): Uint8Array {
    return gzipSync(createTar(Object.entries(files).map(([name, data]) => ({ name: `${root}/${name}`, data }))));
}

function answers(changes: Record<string, Answer> = {}): Record<string, Answer> {
    const found = published();
    return {
        ...found,
        [REPOSITORY]: ok({ ...JSON.parse(String(found[REPOSITORY]?.body)), stargazers_count: 48 }),
        'https://crates.io/api/v1/crates/halogen-link-checker?include=downloads': ok({
            crate: { recent_downloads: 312 },
        }),
        [CRATE]: ok(
            crateArchive({
                'Cargo.toml': '[package]\nname = "halogen-link-checker"\nreadme = "README.md"\n',
                'README.md': '# Link Checker\n\n![The report](docs/report.png)\n',
                '.cargo_vcs_info.json': JSON.stringify({ git: { sha1: SHA }, path_in_vcs: 'rust' }),
            }),
        ),
        [`https://proxy.golang.org/${GO}/@v/v0.2.0.mod`]: ok(`module ${GO}\n`),
        [`https://proxy.golang.org/${GO}/@v/v0.2.1.info`]: ok({
            Version: 'v0.2.1',
            Origin: { VCS: 'git', URL: 'https://github.com/acme/halogen-link-checker', Subdir: 'go', Hash: HASH },
        }),
        [`https://pkg.go.dev/v1/imported-by/${GO}?limit=1`]: ok({ importedBy: { items: [], total: 7 } }),
        [ZIP]: ok(zipSync({ [`${GO}@v0.2.1/README.md`]: new TextEncoder().encode('# Link Checker for Go\n') })),
        [`${REPOSITORY}/contents/CHANGELOG.md?ref=${SHA}`]: ok('## [0.2.0] - 2026-12-10\n\n- Checks images.\n'),
        ...changes,
    };
}

function filesOf(record: Record<string, string | Buffer>): Files {
    return new Map(
        Object.entries(record).map(([path, content]) => {
            const bytes = Buffer.from(content);
            return [path, { path, plain: true, size: bytes.length, read: () => bytes }];
        }),
    );
}

const run: Check = {
    version: '0.2.0',
    halogen: '0.4.1',
    laravel: '0.4.0',
    renderers: ['react'],
    results: { sqlite: 'passed', postgres: 'passed', mysql: 'passed', mariadb: 'failed' },
    run: 'https://github.com/halogenhq/plugins/actions/runs/1/job/2',
    checked_at: '2026-12-17T03:00:00Z',
};

function sourcesOf(changes: Partial<Sources> = {}): Sources {
    const files = filesOf({ ...listingFolder(), ...authorFolder });
    return {
        directory: readDirectory(files),
        files,
        advisories: [],
        builtIns: [],
        checks: { 'link-checker': { rust: [run, { ...run, version: '0.1.0' }] } },
        halogen,
        listed: () => '2026-12-12',
        previous: new Map(),
        now: new Date('2026-12-17T05:00:00Z'),
        ...changes,
    };
}

function indexOf(files: Map<string, Buffer>): Index {
    return JSON.parse(files.get('index.json')?.toString('utf8') ?? '{}') as Index;
}

test('the bundle holds what the website reads, and matches its schema', async () => {
    const { files, warnings } = await publish(sourcesOf(), registriesOf(answers()));
    assert.deepEqual(warnings, []);
    const index = indexOf(files);
    assert.deepEqual(problemsOf(schemas.directory, index), []);
    assert.deepEqual(JSON.parse(files.get('index.schema.json')?.toString('utf8') ?? ''), schemas.directory.schema);

    const [listing] = index.listings;
    assert.equal(listing?.stars.value, 48);
    assert.equal(listing.stars.as_of, '2026-12-17');
    assert.equal(listing.listed, '2026-12-12');
    assert.equal(listing.licence, 'MIT OR Apache-2.0');
    const report = 'media/link-checker/screenshots/report-light.webp';
    const { alt } = listing.cover;
    assert.deepEqual(listing.cover, { light: report, dark: report, width: 1440, height: 900, alt });
    assert.equal(alt, listing.screenshots[0]?.alt);
    assert.ok(files.has(report));

    const { rust, go } = listing.languages;
    assert.equal(rust?.latest, '0.2.0');
    assert.deepEqual(
        rust.releases.map(({ version, withdrawn }) => [version, withdrawn]),
        [
            ['0.3.0', true],
            ['0.2.0', false],
            ['0.1.0', false],
        ],
    );
    assert.deepEqual(rust.usage, { value: 312, as_of: '2026-12-17' });
    assert.deepEqual(rust.checks, [run]);
    assert.deepEqual(rust.readme, {
        path: 'readmes/link-checker/rust.md',
        links: `https://github.com/acme/halogen-link-checker/blob/${SHA}/rust/`,
        images: `https://raw.githubusercontent.com/acme/halogen-link-checker/${SHA}/rust/`,
    });
    assert.equal(files.get('readmes/link-checker/go.md')?.toString(), '# Link Checker for Go\n');
    assert.deepEqual(go?.usage, { value: 7, as_of: '2026-12-17' });
    assert.equal(go.readme?.links, `https://github.com/acme/halogen-link-checker/blob/${HASH}/go/`);
    assert.equal(listing.changelog, 'changelogs/link-checker.md');

    assert.deepEqual(index.authors, [
        {
            login: 'ada',
            name: 'Ada Okafor',
            bio: 'Builds tools for newsrooms. Maintains Link Checker and a few Laravel packages.',
            links: [{ label: 'acme.example.com', url: 'https://acme.example.com' }],
            avatar: 'authors/ada/avatar.webp',
        },
    ]);
    assert.ok(files.has('authors/ada/avatar.webp'));
    assert.deepEqual(Object.keys(JSON.parse(files.get('checks.json')?.toString() ?? '')), ['link-checker']);
});

test('a listing keeps its own cover and dark variants', async () => {
    const folder = 'listings/link-checker';
    const directory = filesOf({
        ...listingFolder('link-checker', `${exampleListing}\n${exampleCover}`),
        ...authorFolder,
        [`${folder}/cover-light.webp`]: mediaFile('cover'),
        [`${folder}/screenshots/report-light.webp`]: webp(2880, 1700),
        [`${folder}/screenshots/report-dark.webp`]: webp(2880, 1700),
    });
    const { files } = await publish(
        sourcesOf({ files: directory, directory: readDirectory(directory) }),
        registriesOf(answers()),
    );
    const [listing] = indexOf(files).listings;
    assert.equal(listing?.cover.light, 'media/link-checker/cover-light.webp');
    const [report] = listing.screenshots;
    assert.equal(report?.dark, 'media/link-checker/screenshots/report-dark.webp');
    assert.deepEqual([report.width, report.height], [2880, 1700]);
    assert.ok(files.has(report.dark));
});

test("a Composer package's entry names Packagist, and its README is PHP's own where the repository has one", async () => {
    const listing = exampleListing.replace(
        /\[languages\.rust\][^]*?(?=\[disclosures\])/,
        `[languages.php]\npackage = "${PHP}"\n\n`,
    );
    const files = filesOf({ ...listingFolder('link-checker', listing), ...authorFolder });
    const answered = (own: Answer) =>
        registriesOf(
            answers({
                [`https://packagist.org/packages/${PHP}/stats.json`]: ok({ downloads: { monthly: 21 } }),
                [`${REPOSITORY}/contents/php/README.md?ref=${PHP_COMMIT}`]: own,
                [`${REPOSITORY}/contents/README.md?ref=${PHP_COMMIT}`]: ok('# Link Checker\n'),
                [`${REPOSITORY}/contents/CHANGELOG.md?ref=${PHP_COMMIT}`]: missing,
            }),
        );
    const sources = sourcesOf({ files, directory: readDirectory(files), checks: {} });
    const bundle = await publish(sources, answered(ok('# Link Checker for PHP\n')));
    assert.deepEqual(bundle.warnings, []);
    assert.deepEqual(problemsOf(schemas.directory, indexOf(bundle.files)), []);
    const php = indexOf(bundle.files).listings[0]?.languages.php;
    assert.equal(php?.kind, 'package');
    assert.equal(php.install, `composer require ${PHP}`);
    assert.deepEqual(php.registry, { name: 'Packagist', url: `https://packagist.org/packages/${PHP}` });
    assert.equal(php.latest, '0.2.0');
    assert.deepEqual(php.usage, { value: 21, as_of: '2026-12-17' });
    assert.equal(bundle.files.get('readmes/link-checker/php.md')?.toString(), '# Link Checker for PHP\n');
    assert.equal(php.readme?.links, `https://github.com/acme/halogen-link-checker/blob/${PHP_COMMIT}/php/`);

    const shared = indexOf((await publish(sources, answered(missing))).files).listings[0]?.languages.php;
    assert.equal(shared?.readme?.links, `https://github.com/acme/halogen-link-checker/blob/${PHP_COMMIT}/`);
});

test("a crate that another repository releases links there, and the changelog stays the listing's", async () => {
    const listing = exampleListing.replace(
        'crate = "halogen-link-checker"',
        'crate = "halogen-link-checker"\nfeatures = ["database-postgres"]\nsource = "https://github.com/acme/monorepo"',
    );
    const files = filesOf({ ...listingFolder('link-checker', listing), ...authorFolder });
    const sources = sourcesOf({ files, directory: readDirectory(files) });
    const changelog = {
        [`${REPOSITORY}/contents/CHANGELOG.md?ref=${SHA}`]: missing,
        [`${REPOSITORY}/contents/CHANGELOG.md?ref=${HASH}`]: ok('## [0.2.1] - 2026-12-11\n'),
    };
    const bundle = await publish(sources, registriesOf(answers(changelog)));
    const [found] = indexOf(bundle.files).listings;
    assert.equal(found?.languages.rust?.install, 'cargo add halogen-link-checker --features database-postgres');
    assert.equal(found.languages.rust.readme?.links, `https://github.com/acme/monorepo/blob/${SHA}/rust/`);
    assert.equal(found.changelog, 'changelogs/link-checker.md');
});

test('a source that fails keeps its last value, and its date', async () => {
    const first = await publish(sourcesOf(), registriesOf(answers()));
    const down: Answer = { status: 503, body: '' };
    const later = await publish(
        sourcesOf({ previous: first.files, now: new Date('2026-12-20T05:00:00Z') }),
        registriesOf(
            answers({
                [REPOSITORY]: down,
                'https://crates.io/api/v1/crates/halogen-link-checker?include=downloads': down,
                [CRATE]: down,
                [`https://pkg.go.dev/v1/module/${GO}?licenses=true`]: down,
                [`${REPOSITORY}/contents/CHANGELOG.md`]: down,
            }),
        ),
    );
    const [listing] = indexOf(later.files).listings;
    assert.deepEqual(listing?.stars, { value: 48, as_of: '2026-12-17' });
    assert.deepEqual(listing.languages.rust?.usage, { value: 312, as_of: '2026-12-17' });
    assert.equal(listing.languages.rust.readme?.path, 'readmes/link-checker/rust.md');
    assert.ok(
        later.files.get('readmes/link-checker/rust.md')?.equals(first.files.get('readmes/link-checker/rust.md')!),
    );
    assert.equal(listing.languages.go?.latest, 'v0.2.1');
    assert.ok(later.files.has('readmes/link-checker/go.md'));
    assert.equal(later.warnings.length, 5);
    assert.equal(listing.changelog, 'changelogs/link-checker.md');
    assert.ok(later.files.has('changelogs/link-checker.md'));
    assert.match(later.warnings.join(), /so it keeps its last value/);

    const never = await publish(sourcesOf(), registriesOf(answers({ [REPOSITORY]: down })));
    assert.deepEqual(indexOf(never.files).listings[0]?.stars, { value: null, as_of: null });
});

test('a last bundle of another format keeps none of its values', async () => {
    const older = {
        version: 1,
        listings: [{ id: 'link-checker', editions: {}, stars: { value: 9, as_of: '2026-12-01' } }],
    };
    const previous = new Map([['index.json', Buffer.from(JSON.stringify(older))]]);
    const down: Answer = { status: 503, body: '' };
    const { files } = await publish(sourcesOf({ previous }), registriesOf(answers({ [REPOSITORY]: down })));
    const index = indexOf(files);
    assert.equal(index.version, 2);
    assert.deepEqual(index.listings[0]?.stars, { value: null, as_of: null });
});

test('a bundle with nothing new keeps its date, so that the branch gets no commit', async () => {
    const first = await publish(sourcesOf(), registriesOf(answers()));
    const same = await publish(
        sourcesOf({ previous: first.files, now: new Date('2026-12-17T18:00:00Z') }),
        registriesOf(answers()),
    );
    assert.equal(indexOf(same.files).generated_at, '2026-12-17T05:00:00Z');
    assert.deepEqual([...same.files.keys()].sort(), [...first.files.keys()].sort());
    const starred = await publish(
        sourcesOf({ previous: first.files, now: new Date('2026-12-17T18:00:00Z') }),
        registriesOf(
            answers({
                [REPOSITORY]: ok({ ...JSON.parse(String(published()[REPOSITORY]?.body)), stargazers_count: 49 }),
            }),
        ),
    );
    assert.equal(indexOf(starred.files).generated_at, '2026-12-17T18:00:00Z');
});

test("an author without an avatar gets GitHub's", async () => {
    const files = filesOf({ ...listingFolder(), 'authors/ada/author.toml': authorFolder['authors/ada/author.toml']! });
    const avatar: Answer = { status: 200, body: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) };
    const registries = registriesOf(
        answers({
            'https://api.github.com/users/ada': ok({ avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4' }),
            'https://avatars.githubusercontent.com/u/1?v=4&s=256': avatar,
        }),
    );
    const { files: bundle } = await publish(sourcesOf({ directory: readDirectory(files), files }), registries);
    assert.equal(indexOf(bundle).authors[0]?.avatar, 'authors/ada/avatar.png');
    assert.ok(bundle.has('authors/ada/avatar.png'));
});

test("a package that isn't public has no release, and nothing checked", async () => {
    const registries = registriesOf(
        answers({ 'https://index.crates.io/ha/lo/halogen-link-checker': { status: 404, body: '' } }),
    );
    const { files } = await publish(sourcesOf({ checks: {} }), registries);
    const rust = indexOf(files).listings[0]?.languages.rust;
    assert.equal(rust?.public, false);
    assert.deepEqual([rust.latest, rust.releases, rust.checks, rust.readme], [null, [], [], null]);
});

test("Cargo's README is the one that the packed manifest names, beside the commit it came from", () => {
    const named = crateArchive({
        'Cargo.toml': '[package]\nreadme = "docs/OVERVIEW.md"\n',
        'docs/OVERVIEW.md': '# Overview\n',
        'README.md': '# Not this one\n',
    });
    assert.deepEqual(crateReadme(Buffer.from(named), 'halogen-link-checker', '0.2.0'), {
        markdown: '# Overview\n',
        directory: '',
    });
    const none = crateArchive({ 'Cargo.toml': '[package]\nreadme = false\n', 'README.md': '# Hidden\n' });
    assert.equal(crateReadme(Buffer.from(none), 'halogen-link-checker', '0.2.0').markdown, undefined);
    const other = crateArchive({ 'README.md': '# Another crate\n' }, 'halogen-other-0.2.0');
    assert.equal(crateReadme(Buffer.from(other), 'halogen-link-checker', '0.2.0').markdown, undefined);
    const zip = zipSync({ [`${GO}@v0.2.1/sub/README.md`]: new TextEncoder().encode('# Nested\n') });
    assert.equal(moduleReadme(Buffer.from(zip), GO, 'v0.2.1'), undefined);
});

test("official is every package in Halogen's own hands", () => {
    const official = listingOf({
        languages: {
            rust: { crate: 'halogen-health' },
            go: { module: 'github.com/halogenhq/halogen-health/go' },
        },
    });
    assert.equal(isOfficial(official, ['datlechin', 'github:halogenhq:crates']), true);
    assert.equal(isOfficial(official, ['datlechin']), false);
    assert.equal(isOfficial(listingOf({ languages: { go: { module: 'halogenhq.dev/halogen-health' } } }), []), true);
    assert.equal(isOfficial(listingOf({ languages: { go: { module: GO } } }), []), false);
    assert.equal(isOfficial(listingOf({ languages: { php: { package: 'halogen/health' } } }), []), true);
    assert.equal(isOfficial(listingOf({ languages: { php: { package: PHP } } }), []), false);
    const kit = listingOf({ type: 'kit', languages: { rust: { starter: 'https://github.com/halogenhq/starter' } } });
    assert.equal(isOfficial(kit, []), true);
});

test('labels state what the registries and the advisories say', () => {
    const releases = (latest: string, published: string, withdrawn = false) => ({
        latest,
        releases: [{ version: latest, published, halogen: '^0.4.0', withdrawn }],
    });
    const listing = listingOf({ abandoned: true });
    assert.deepEqual(labelsOf(listing, true, [['rust', releases('0.2.0', '2026-12-16T00:00:00Z')]], halogen, []), [
        'abandoned',
        'archived',
    ]);
    const advisory = {
        id: 'HALOGEN-2026-0001',
        plugin: 'link-checker',
        summary: 'Reads another tenant’s links',
        severity: 'high' as const,
        url: 'https://github.com/acme/halogen-link-checker/security/advisories/1',
        affected: [{ introduced: '0.2.0', fixed: '0.2.1' }],
    };
    assert.deepEqual(
        labelsOf(listingOf(), false, [['go', releases('v0.2.0', '2026-10-15T00:00:00Z', true)]], halogen, [advisory]),
        ['yanked', 'advisory', 'unmaintained'],
    );
});
