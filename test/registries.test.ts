import assert from 'node:assert/strict';
import { test } from 'node:test';

import { githubSlug, latest } from '../src/registries.ts';
import { ok, registriesOf } from './support.ts';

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
