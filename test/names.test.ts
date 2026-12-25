import assert from 'node:assert/strict';
import { test } from 'node:test';

import { idOf, idsOf, nameProblems, sharedNames } from '../src/names.ts';
import { listingOf } from './support.ts';

test('the languages share a name', () => {
    assert.deepEqual(sharedNames('rust', 'acme-halogen-seo'), ['acme-halogen-seo']);
    assert.deepEqual(sharedNames('go', 'github.com/acme/acme-halogen-seo/go'), ['acme-halogen-seo']);
    assert.deepEqual(sharedNames('go', 'github.com/acme/acme-halogen-seo/go/v2'), ['acme-halogen-seo']);
    assert.deepEqual(sharedNames('go', 'github.com/acme/acme-halogen-seo'), ['acme-halogen-seo']);
    assert.deepEqual(sharedNames('php', 'halogen/health'), ['halogen-health']);
    assert.deepEqual(sharedNames('php', 'acme/acme-halogen-seo'), ['acme-halogen-seo']);
});

test("the ID is the package's name without Halogen's", () => {
    assert.equal(idOf('rust', 'halogen-link-checker'), 'link-checker');
    assert.equal(idOf('rust', 'acme-halogen-seo'), 'acme-halogen-seo');
});

test("a Composer package's vendor stands for the prefix, and may be left out of the ID", () => {
    assert.equal(idOf('php', 'halogen/health'), 'health');
    assert.deepEqual(idsOf('php', 'acme/halogen-seo'), ['acme-halogen-seo', 'seo']);
    const listed = (id: string, path: string) =>
        nameProblems(listingOf({ id, languages: { php: { package: path } } })).join();
    assert.equal(listed('link-checker', 'acme/halogen-link-checker'), '');
    assert.equal(listed('acme-halogen-link-checker', 'acme/halogen-link-checker'), '');
    assert.match(listed('checker', 'acme/halogen-link-checker'), /is `acme-halogen-link-checker` or `link-checker`/);
    assert.match(listed('link-checker', 'acme/link-checker'), /isn't named `<vendor>\/halogen-<name>`/);
    assert.match(listed('halogenhq-halogen-seo', 'halogenhq/halogen-seo'), /official/);
});

test('a listing that follows the rules has no problem', () => {
    assert.deepEqual(nameProblems(listingOf()), []);
    assert.deepEqual(
        nameProblems(listingOf({ id: 'acme-halogen-seo', languages: { rust: { crate: 'acme-halogen-seo' } } })),
        [],
    );
});

test('a package that names no Halogen is refused', () => {
    assert.match(nameProblems(listingOf({ languages: { rust: { crate: 'link-checker' } } })).join(), /isn't named/);
    assert.match(nameProblems(listingOf({ languages: { go: { module: 'acme.com/halogen' } } })).join(), /isn't named/);
});

test("an ID that isn't the package's is refused", () => {
    const problems = nameProblems(listingOf({ languages: { rust: { crate: 'acme-halogen-link-checker' } } }));
    assert.match(problems.join(), /the ID of `acme-halogen-link-checker` is/);
});

test('no name suggests an official plugin', () => {
    const crate = 'halogenhq-halogen-seo';
    assert.match(nameProblems(listingOf({ id: crate, languages: { rust: { crate } } })).join(), /official/);
    assert.match(nameProblems(listingOf({ name: 'Official Link Checker' })).join(), /official/);
});

test("an ID of Halogen's own files is refused", () => {
    const listing = listingOf({ id: 'halogen-react', languages: { rust: { crate: 'halogen-halogen-react' } } });
    assert.match(nameProblems(listing).join(), /taken by Halogen's own files/);
});

test('an ID of a page of the directory is refused', () => {
    const listing = listingOf({ id: 'authors', languages: { rust: { crate: 'halogen-authors' } } });
    assert.deepEqual(nameProblems(listing), [
        'the ID `authors` is taken by a page of the directory, halogenhq.dev/plugins/authors',
    ]);
});

test("a kit's ID names no package, and suggests no official listing either", () => {
    const starter = { starter: 'https://github.com/acme/newsroom-starter' };
    const kit = listingOf({ id: 'newsroom-starter', type: 'kit', languages: { rust: starter } });
    assert.deepEqual(nameProblems(kit), []);
    assert.match(nameProblems({ ...kit, id: 'official-starter' }).join(), /the ID `official-starter` suggests/);
});
