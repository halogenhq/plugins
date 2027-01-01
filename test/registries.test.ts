import assert from 'node:assert/strict';
import { test } from 'node:test';

import { githubSlug, latest } from '../src/registries.ts';
import { ok, packagist, registriesOf } from './support.ts';

const registries = registriesOf();

test("crates.io's index gives a crate's versions and what they require", async () => {
    const versions = await registries.crateVersions('halogen-react');
    assert.deepEqual(
        versions?.map(({ version, requires }) => [version, requires.halogen]),
        [
            ['0.0.1', undefined],
            ['0.1.0', '^0.1.0'],
            ['0.2.0', '^0.2.0'],
            ['0.3.0', '^0.3.0'],
        ],
    );
    assert.equal(versions?.at(-1)?.published, '2026-12-15T01:22:56Z');
    assert.equal(await registries.crateVersions('halogen-no-such-crate'), undefined);
});

test("crates.io's API gives a release, its downloads in 90 days and its crate's owners", async () => {
    const release = await registries.crateRelease('halogen-react', '0.3.0');
    assert.equal(release?.license, 'MIT');
    assert.ok(release.trustpub_data);
    assert.equal(await registries.crateRecentDownloads('halogen-react'), 235);
    const [owner] = await registries.crateOwners('halogen-react');
    assert.equal(owner?.kind, 'user');
    assert.equal(owner.github_username_matches, true);
});

test('the crates that depend on Halogen come with their repository', async () => {
    assert.deepEqual(await registries.crateDependents('halogen'), [
        { crate: 'halogen-react', repository: 'https://github.com/halogenhq/halogen' },
    ]);
});

test('pkg.go.dev gives a module, its licenses and its tagged versions', async () => {
    const module = await registries.goModule('github.com/BurntSushi/toml');
    assert.equal(module?.deprecated, false);
    assert.deepEqual(module.licenses?.[0]?.types, ['MIT']);
    const versions = await registries.goVersions('github.com/BurntSushi/toml');
    assert.equal(latest(versions, (version) => version.retracted)?.version, 'v1.6.0');
    assert.equal(await registries.goModule('github.com/halogenhq/no-such-module'), undefined);
});

test('a module without a tag or an importer has none', async () => {
    assert.deepEqual(await registries.goVersions('halogenhq.dev/halogen'), []);
    assert.deepEqual(await registries.goDependents('halogenhq.dev/halogen', 'halogenhq.dev/'), []);
});

test("pkg.go.dev counts a module's importers without listing them", async () => {
    assert.equal(await registries.goImporters('github.com/BurntSushi/toml'), 38240);
});

test("the module proxy's paths write a capital as it asks", async () => {
    const origin = await registries.goOrigin('github.com/BurntSushi/toml', 'v1.6.0');
    assert.equal(origin?.URL, 'https://github.com/BurntSushi/toml');
    assert.match((await registries.goMod('github.com/BurntSushi/toml', 'v1.6.0')) ?? '', /^module github\.com/);
});

test("Packagist gives a package's tagged versions, its source and its installs in 30 days", async () => {
    const versions = await registries.packageVersions('composer/metadata-minifier');
    assert.deepEqual(
        versions?.map(({ version, published, licenses }) => [version, published, licenses]),
        [
            ['1.0.1', '2026-06-30T11:37:18+00:00', ['MIT']],
            ['1.0.0', '2021-04-07T13:39:25+00:00', ['MIT']],
        ],
    );
    assert.equal(versions?.[0]?.source?.url, 'https://github.com/composer/metadata-minifier.git');
    assert.deepEqual(versions?.[1]?.requires, { php: '^5.3.2 || ^7.0 || ^8.0' });
    assert.ok(((await registries.packageDownloads('composer/metadata-minifier')) ?? 0) > 1_000_000);
    assert.deepEqual(await registries.packageVersions('halogen/halogen'), []);
    assert.equal(await registries.packageVersions('halogen/no-such-package'), undefined);
    assert.deepEqual(await registries.packageDependents('halogen/halogen'), ['halogen/tags']);
});

test('a version of Packagist drops what it unsets, and a tag that is no semantic version is left out', async () => {
    const minified = registriesOf(
        packagist(
            'acme/x',
            { version: 'v2.0.0', require: { php: '^8.4' }, abandoned: 'acme/y' },
            { version: '1.0.0.1' },
            { version: '1.0.0', require: '__unset' },
        ),
    );
    assert.deepEqual(
        (await minified.packageVersions('acme/x'))?.map(({ version, requires, abandoned }) => [
            version,
            requires,
            abandoned,
        ]),
        [
            ['2.0.0', { php: '^8.4' }, true],
            ['1.0.0', {}, true],
        ],
    );
});

test("importers are read page by page and counted once by module, without Halogen's own", async () => {
    const url = 'https://pkg.go.dev/v1/imported-by/halogenhq.dev/halogen';
    const paged = registriesOf({
        [url]: ok({ importedBy: { items: ['acme.com/a/x', 'halogenhq.dev/halogen/form'], nextPageToken: 'a b' } }),
        [`${url}?token=a%20b`]: ok({ importedBy: { items: ['acme.com/a/y', 'acme.com/ab'] } }),
        'https://pkg.go.dev/v1/package/acme.com/a/x': ok({ modulePath: 'acme.com/a' }),
        'https://pkg.go.dev/v1/package/acme.com/ab': ok({ modulePath: 'acme.com/ab' }),
    });
    assert.deepEqual(await paged.goDependents('halogenhq.dev/halogen', 'halogenhq.dev/'), [
        'acme.com/a',
        'acme.com/ab',
    ]);
});

test('the latest release is the highest stable one that is left', () => {
    const versions = ['0.9.0', '0.10.0', '0.11.0-beta.1', '0.12.0'].map((version) => ({ version }));
    assert.equal(latest(versions, ({ version }) => version === '0.12.0')?.version, '0.10.0');
    assert.equal(latest(versions.slice(2, 3), () => false)?.version, '0.11.0-beta.1');
    assert.equal(
        latest(versions, () => true),
        undefined,
    );
});

test("a repository is read from GitHub's URLs alone", () => {
    assert.equal(githubSlug('https://github.com/acme/halogen-seo'), 'acme/halogen-seo');
    assert.equal(githubSlug('https://github.com/acme/halogen-seo.git'), 'acme/halogen-seo');
    assert.equal(githubSlug('https://github.com/acme/halogen-seo/tree/main/rust'), 'acme/halogen-seo');
    for (const url of [
        'https://github.com/acme/..',
        'https://github.com/acme/../x',
        'https://github.com.example.com/acme/seo',
        'https://gitlab.com/acme/seo',
        'https://github.com/acme/seo?x=1',
    ]) {
        assert.equal(githubSlug(url), undefined, url);
    }
});
