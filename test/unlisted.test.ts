import assert from 'node:assert/strict';
import { test } from 'node:test';

import { issueOf, unlistedPackages } from '../src/unlisted.ts';
import { GO, listingOf, PHP, ok, registriesOf } from './support.ts';

test("a package is unlisted when it isn't Halogen's and no listing has it", async () => {
    const dependents = ['halogen-react', 'halogen-seo', 'halogen-link-checker'].map((crate) => {
        return { crate, repository: crate === 'halogen-react' ? 'https://github.com/halogenhq/halogen' : null };
    });
    const registries = registriesOf({
        'https://crates.io/api/v1/crates/halogen/reverse_dependencies?per_page=100&page=1': ok({
            versions: dependents,
            meta: { total: 3 },
        }),
        'https://pkg.go.dev/v1/imported-by/halogenhq.dev/halogen': ok({ importedBy: { items: [`${GO}/ui`] } }),
        'https://packagist.org/packages/halogen/halogen/dependents.json?order_by=none&requires=require': ok({
            packages: [{ name: PHP }],
            next: 'https://packagist.org/packages/halogen/halogen/dependents.json?order_by=none&page=2&requires=require',
        }),
        'https://packagist.org/packages/halogen/halogen/dependents.json?order_by=none&page=2&requires=require': ok({
            packages: [{ name: 'acme/halogen-seo' }],
        }),
        [`https://pkg.go.dev/v1/package/${GO}/ui`]: ok({ modulePath: GO }),
    });
    const listed = listingOf({ languages: { rust: { crate: 'halogen-link-checker' }, php: { package: PHP } } });
    const unlisted = await unlistedPackages(registries, new Map([['link-checker', listed]]));
    assert.deepEqual(unlisted, { crates: ['halogen-seo'], modules: [GO], packages: ['acme/halogen-seo'] });
    assert.match(issueOf(unlisted), /\(https:\/\/packagist\.org\/packages\/acme\/halogen-seo\)/);
    assert.match(issueOf(unlisted), /- \[`halogen-seo`\]\(https:\/\/crates\.io\/crates\/halogen-seo\)/);
    assert.equal(issueOf({ crates: [], modules: [], packages: [] }), '');
});
