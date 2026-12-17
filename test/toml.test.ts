import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { readBuiltIns, readListing } from '../src/toml.ts';
import { exampleListing as valid } from './support.ts';

function problemsOf(from: string, to: string): string[] {
    assert.ok(valid.includes(from), from);
    return readListing(Buffer.from(valid.replace(from, to))).problems;
}

test("the guide's listing is read", () => {
    const { value, problems } = readListing(Buffer.from(valid));
    assert.deepEqual(problems, []);
    assert.equal(value?.editions.go?.level, 'partial');
});

test('an unknown key is refused at every level', () => {
    assert.deepEqual(problemsOf('id = ', 'stars = 5\nid = '), ['the file has an unknown key, `stars`']);
    assert.match(problemsOf('crate = ', 'official = true\ncrate = ').join(), /editions\.rust has an unknown key/);
    assert.match(problemsOf('telemetry = ', 'tracking = true\ntelemetry = ').join(), /disclosures has an unknown key/);
    assert.notDeepEqual(problemsOf('type = "free"', 'type = "free"\nprice = 5'), []);
});

test('every disclosure is required', () => {
    assert.match(problemsOf('telemetry = false', '').join(), /telemetry/);
    assert.match(problemsOf('external_services = []', '').join(), /external_services/);
});

test('a category comes from the list', () => {
    assert.match(problemsOf('"operations"', '"misc"').join(), /categories\.0 must be one of fields, /);
});

test('a paid listing needs a URL', () => {
    assert.notDeepEqual(problemsOf('type = "free"', 'type = "paid"'), []);
    assert.deepEqual(problemsOf('type = "free"', 'type = "paid"\nurl = "https://acme.example.com/buy"'), []);
});

test('only an https URL with a host name is read', () => {
    const docs = 'https://acme.example.com/link-checker';
    for (const url of [
        'http://acme.example.com',
        'https://localhost/docs',
        'https://127.0.0.1/docs',
        'https://[::1]/docs',
        'https://ada:secret@acme.example.com',
        'https://acme.example.com:8080/',
        'javascript:alert(1)',
        'https://acme.example.com/ a',
    ]) {
        assert.notDeepEqual(problemsOf(docs, url), [], url);
    }
});

test("a listing's text has no markup and no line break", () => {
    const description = 'Finds broken links in your records and lists them by resource.';
    for (const text of ['<b>Bold</b>', '[A link](x)', '`code`', 'Two\\nlines', ' A space', '']) {
        assert.notDeepEqual(problemsOf(description, text), [], text);
    }
});

test('a successor needs an abandoned listing', () => {
    assert.notDeepEqual(problemsOf('authors = ["ada"]', 'authors = ["ada"]\nsuccessor = "links"'), []);
    assert.deepEqual(problemsOf('authors = ["ada"]', 'authors = ["ada"]\nabandoned = true\nsuccessor = "links"'), []);
});

test("a file that isn't TOML or UTF-8 is a problem and not a crash", () => {
    assert.match(readListing(Buffer.from('id = ')).problems.join(), /isn't TOML/);
    assert.match(readListing(Buffer.from([0x69, 0x64, 0xff])).problems.join(), /isn't TOML/);
});

test("core's features are read, with a listing's categories and description", () => {
    const { value, problems } = readBuiltIns(readFileSync(new URL('../built-in.toml', import.meta.url)));
    assert.deepEqual(problems, []);
    assert.ok(value && value.feature.length > 0);

    const feature = [
        '[[feature]]',
        'id = "undo"',
        'name = "Undo"',
        'categories = ["actions"]',
        'description = "Takes it back."',
        'docs = "actions/undo"',
        'editions = ["rust"]',
        '',
    ].join('\n');
    const problemsOf = (file: string) => readBuiltIns(Buffer.from(file)).problems;
    assert.deepEqual(problemsOf(feature), []);
    assert.match(problemsOf(feature.replace('"actions"]', '"undoing"]')).join(), /must be one of/);
    assert.match(problemsOf(feature.replace('Takes it back.', '**Takes** it back.')).join(), /pattern/);
    assert.deepEqual(problemsOf(`${feature}${feature}`), ['feature `undo` is there twice']);
});
