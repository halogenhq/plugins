import assert from 'node:assert/strict';
import { test } from 'node:test';

import { crateFacts, moduleFacts, packageFacts } from '../src/facts.ts';
import { GO, missing, ok, PHP, published, registriesOf } from './support.ts';

test("the facts are the registries' answers, and a lost package is null", async () => {
    const answers = { ...published(), [`https://proxy.golang.org/${GO}/@v/v0.2.0.mod`]: ok(`module ${GO}\n`) };
    const registries = registriesOf(answers);
    const crate = await crateFacts(registries, 'halogen-link-checker');
    assert.equal(crate?.latest, '0.2.0');
    assert.equal(crate.repository, 'https://github.com/acme/halogen-link-checker');
    assert.equal(crate.trusted_publishing, false);
    assert.deepEqual(crate.versions.at(-1), { version: '0.3.0', published: null, halogen: '^0.4.0', yanked: true });
    const module = await moduleFacts(registries, GO);
    assert.equal(module?.latest, 'v0.2.1');
    assert.deepEqual(
        module.versions.map(({ halogen }) => halogen),
        ['v0.4.0', null],
    );
    assert.deepEqual(await packageFacts(registries, PHP), {
        package: PHP,
        latest: '0.2.0',
        license: 'MIT',
        abandoned: false,
        repository: 'https://github.com/acme/halogen-link-checker.git',
        versions: [
            { version: '0.2.0', published: '2026-12-10T00:05:00+00:00', halogen: '^0.6' },
            { version: '0.1.0', published: '2026-12-08T00:00:00+00:00', halogen: '^0.6' },
        ],
    });
    assert.equal(await packageFacts(registries, 'halogen/no-such-package'), null);
    const lost = registriesOf({ ...answers, 'https://index.crates.io/ha/lo/halogen-link-checker': missing });
    assert.equal(await crateFacts(lost, 'halogen-link-checker'), null);
});
