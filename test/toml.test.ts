import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { readAuthor, readBuiltIns, readListing } from '../src/toml.ts';
import { exampleAuthor, exampleListing as valid } from './support.ts';

function problemsOf(from: string, to: string, file = valid): string[] {
    assert.ok(file.includes(from), from);
    return readListing(Buffer.from(file.replace(from, to))).problems;
}

const CATEGORIES = 'categories = ["operations", "content-and-media"]\n';
const RUST = '[languages.rust]\ncrate = "halogen-link-checker"';
const SCREENSHOTS = /\[\[screenshots\]\][^]*/;

test("the guide's listing and author are read", () => {
    const { value, problems } = readListing(Buffer.from(valid));
    assert.deepEqual(problems, []);
    assert.equal(value?.languages.go && 'module' in value.languages.go && value.languages.go.level, 'partial');
    assert.deepEqual(readAuthor(Buffer.from(exampleAuthor)).problems, []);
});

test('an unknown key is refused at every level', () => {
    assert.deepEqual(problemsOf('id = ', 'stars = 5\nid = '), ['the file has an unknown key, `stars`']);
    assert.match(problemsOf('crate = ', 'official = true\ncrate = ').join(), /languages\.rust has an unknown key/);
    assert.match(problemsOf('telemetry = ', 'tracking = true\ntelemetry = ').join(), /disclosures has an unknown key/);
    assert.match(
        problemsOf('alt = "The broken', 'width = 1\nalt = "The broken').join(),
        /screenshots\.0 has an unknown key/,
    );
});

test('a Composer package is listed by its vendor and its name', () => {
    const listed = (path: string) => problemsOf(RUST, `[languages.php]\npackage = "${path}"`);
    assert.deepEqual(listed('acme/halogen-link-checker'), []);
    assert.match(listed('halogen-link-checker').join(), /languages\.php\.package/);
    assert.match(listed('Acme/Halogen').join(), /languages\.php\.package/);
});

test('every disclosure is required', () => {
    assert.match(problemsOf('telemetry = false', '').join(), /telemetry/);
    assert.match(problemsOf('external_services = []', '').join(), /external_services/);
});

test("a plugin's categories come from the list, and no other type has any", () => {
    assert.match(problemsOf('"operations"', '"misc"').join(), /categories\.0 must be one of fields, /);
    assert.match(problemsOf('"operations"', '"themes"').join(), /must be one of/);
    assert.match(problemsOf(CATEGORIES, '').join(), /required property 'categories'/);
    const iconSet = valid.replace('type = "plugin"', 'type = "icon-set"');
    assert.deepEqual(problemsOf(CATEGORIES, 'categories = ["fields"]\n', iconSet), [
        'categories: only a plugin has categories',
    ]);
    assert.deepEqual(problemsOf(CATEGORIES, '', iconSet), []);
});

test('a theme names its contract, and only a theme does', () => {
    const theme = valid.replace('type = "plugin"', 'type = "theme"').replace(CATEGORIES, '');
    assert.match(readListing(Buffer.from(theme)).problems.join(), /required property 'theme'/);
    assert.deepEqual(problemsOf('[[screenshots]]', '[theme]\ncontract = 1\n\n[[screenshots]]', theme), []);
    assert.notDeepEqual(problemsOf('[[screenshots]]', '[theme]\ncontract = 0\n\n[[screenshots]]', theme), []);
    assert.deepEqual(problemsOf('[[screenshots]]', '[theme]\ncontract = 1\n\n[[screenshots]]'), [
        'theme: only a theme names its contract',
    ]);
});

test("a kit's languages name its starter's repository, and no package", () => {
    const kit = valid.replace('type = "plugin"', 'type = "kit"').replace(CATEGORIES, '');
    const starter = '[languages.rust]\nstarter = "https://github.com/acme/newsroom-starter"';
    const go = /\[languages\.go\][^[]*/;
    assert.deepEqual(readListing(Buffer.from(kit.replace(RUST, starter).replace(go, ''))).problems, []);
    assert.match(readListing(Buffer.from(kit)).problems.join(), /languages\.rust has an unknown key, `crate`/);
    const other = '[languages.rust]\nstarter = "https://gitlab.com/acme/newsroom-starter"';
    assert.match(readListing(Buffer.from(kit.replace(RUST, other).replace(go, ''))).problems.join(), /pattern/);
});

test('a paid listing has its price, and a free one none', () => {
    assert.match(problemsOf('model = "free"', 'model = "paid"').join(), /required property 'amount'/);
    const paid = 'model = "paid"\namount = 29\ncurrency = "USD"\nperiod = "once"\nurl = "https://acme.example.com/buy"';
    assert.deepEqual(problemsOf('model = "free"', paid), []);
    assert.match(problemsOf('model = "free"', paid.replace('"once"', '"week"')).join(), /price\.period must be one/);
    assert.match(problemsOf('model = "free"', paid.replace('"USD"', '"usd"')).join(), /price\.currency/);
    assert.match(problemsOf('model = "free"', paid.replace('29', '0')).join(), /price\.amount/);
    assert.deepEqual(problemsOf('model = "free"', 'model = "free"\namount = 5'), [
        'price.amount: only a paid listing has a price',
    ]);
});

test('a listing has one to eight screenshots, each with its alt text', () => {
    assert.match(readListing(Buffer.from(valid.replace(SCREENSHOTS, ''))).problems.join(), /'screenshots'/);
    const screenshot = '[[screenshots]]\nname = "a"\nviewport = "desktop"\nalt = "A"\n\n';
    const nine = valid.replace(SCREENSHOTS, screenshot.repeat(9));
    assert.match(readListing(Buffer.from(nine)).problems.join(), /screenshots must NOT have more than 8 items/);
    assert.match(problemsOf('viewport = "desktop"', 'viewport = "tablet"').join(), /viewport must be one of/);
    assert.match(
        problemsOf('alt = "The broken links report, grouped by resource, with Check again"', '').join(),
        /required property 'alt'/,
    );
    assert.match(problemsOf('name = "report"', 'name = "The report"').join(), /screenshots\.0\.name/);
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
    assert.notDeepEqual(problemsOf('caption = "The report"', 'caption = "<i>The report</i>"'), []);
});

test("an author's login is lowercase, and their links are four at most", () => {
    const problemsOf = (file: string) => readAuthor(Buffer.from(file)).problems;
    assert.match(problemsOf(exampleAuthor.replace('login = "ada"', 'login = "Ada"')).join(), /login/);
    assert.match(problemsOf(exampleAuthor.replace('Builds tools', 'x'.repeat(160))).join(), /bio/);
    const links = exampleAuthor.replace(
        /\[\[links\]\][^]*/,
        '[[links]]\nlabel = "a"\nurl = "https://a.example.com"\n\n'.repeat(5),
    );
    assert.match(problemsOf(links).join(), /links must NOT have more than 4 items/);
    assert.deepEqual(problemsOf(exampleAuthor.replace(/\[\[links\]\][^]*/, '')), []);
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
        'languages = ["rust"]',
        '',
    ].join('\n');
    const problemsOf = (file: string) => readBuiltIns(Buffer.from(file)).problems;
    assert.deepEqual(problemsOf(feature), []);
    assert.match(problemsOf(feature.replace('"actions"]', '"undoing"]')).join(), /must be one of/);
    assert.match(problemsOf(feature.replace('Takes it back.', '**Takes** it back.')).join(), /pattern/);
    assert.deepEqual(problemsOf(`${feature}${feature}`), ['feature `undo` is there twice']);
});
