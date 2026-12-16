import assert from 'node:assert/strict';
import { test } from 'node:test';

import { factsOf } from '../src/facts.ts';
import { GO, listingOf, missing, ok, published, registriesOf } from './support.ts';

test("the facts are the registries' answers, and a lost package is null", async () => {
    const answers = {
        ...published(),
        'https://crates.io/api/v1/crates/halogen-link-checker?include=': ok({ crate: { downloads: 12 } }),
        [`https://proxy.golang.org/${GO}/@v/v0.2.0.mod`]: ok(`module ${GO}\n`),
    };
    const listings = new Map([['link-checker', listingOf()]]);
    const { 'link-checker': facts } = await factsOf(registriesOf(answers), listings);
    assert.equal(facts?.archived, false);
    assert.equal(facts.rust?.latest, '0.2.0');
    assert.equal(facts.rust.downloads, 12);
    assert.equal(facts.rust.trusted_publishing, false);
    assert.deepEqual(facts.rust.versions.at(-1), {
        version: '0.3.0',
        published: null,
        halogen: '^0.4.0',
        yanked: true,
    });
    assert.equal(facts.go?.latest, 'v0.2.1');
    assert.deepEqual(
        facts.go.versions.map(({ halogen }) => halogen),
        ['v0.4.0', null],
    );
    const lost = { ...answers, 'https://index.crates.io/ha/lo/halogen-link-checker': missing };
    assert.equal((await factsOf(registriesOf(lost), listings))['link-checker']?.rust, null);
});
