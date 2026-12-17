import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readDirectory } from '../src/directory.ts';
import type { Files } from '../src/files.ts';
import { authorFolder, exampleListing, listingFolder, mediaFile, png, webp } from './support.ts';

function filesOf(record: Record<string, string | Buffer>): Files {
    return new Map(
        Object.entries(record).map(([path, content]) => {
            const bytes = Buffer.from(content);
            return [path, { path, plain: true, size: bytes.length, read: () => bytes }];
        }),
    );
}

function problemsOf(record: Record<string, string | Buffer>): string[] {
    return readDirectory(filesOf(record)).problems.map(({ file, message }) => `${file}: ${message}`);
}

const FOLDER = 'listings/link-checker';
const listed = { ...listingFolder(), ...authorFolder };

test("the guide's listing and its author are read", () => {
    const { listings, authors, problems } = readDirectory(filesOf(listed));
    assert.deepEqual(problems, []);
    assert.deepEqual([...listings.keys()], ['link-checker']);
    assert.equal(authors.get('ada')?.name, 'Ada Okafor');
});

test('each image is there in both variants, at its size, and nothing else is', () => {
    const { [`${FOLDER}/cover-dark.webp`]: _, ...missing } = listed;
    assert.deepEqual(problemsOf(missing), [`${FOLDER}/cover-dark.webp: it's missing`]);
    assert.deepEqual(
        problemsOf({ ...listed, [`${FOLDER}/screenshots/report-phone-dark.webp`]: mediaFile('desktop') }),
        [`${FOLDER}/screenshots/report-phone-dark.webp: it is 2880×1800, and a phone screenshot is 1170×2532`],
    );
    assert.deepEqual(problemsOf({ ...listed, [`${FOLDER}/cover-light.webp`]: png(1600, 1000) }), [
        `${FOLDER}/cover-light.webp: it isn't a WebP image`,
    ]);
    const extra = problemsOf({ ...listed, [`${FOLDER}/cover.png`]: png(1600, 1000), [`${FOLDER}/notes.toml`]: '' });
    assert.equal(extra.length, 2);
    assert.match(extra.join(), /cover\.png: it isn't one of the folder's files/);
    assert.match(extra.join(), /notes\.toml: it isn't one of the folder's files/);
});

test("the schema's rules across screenshots", () => {
    const twice = exampleListing.replace('name = "report-phone"', 'name = "report"');
    assert.match(
        problemsOf({ ...listingFolder('link-checker', twice), ...authorFolder }).join(),
        /`report` is there twice/,
    );
    const phoneOnly = exampleListing.replace('viewport = "desktop"', 'viewport = "phone"');
    const files = { ...listingFolder('link-checker', phoneOnly), ...authorFolder };
    assert.match(problemsOf(files).join(), /it needs a desktop screenshot/);
    const theme = exampleListing
        .replace('type = "plugin"', 'type = "theme"')
        .replace(/categories = .*\n/, '')
        .replace('[cover]', '[theme]\ncontract = 1\n\n[cover]');
    assert.match(
        problemsOf({ ...listingFolder('link-checker', theme), ...authorFolder }).join(),
        /a theme's screenshots are dashboard, list, form, and it lacks dashboard, list, form/,
    );
});

test('a paid listing names a currency that exists', () => {
    const paid = exampleListing.replace(
        'model = "free"',
        'model = "paid"\namount = 29\ncurrency = "XYZ"\nperiod = "once"\nurl = "https://acme.example.com/buy"',
    );
    assert.deepEqual(problemsOf({ ...listingFolder('link-checker', paid), ...authorFolder }), [
        `${FOLDER}/listing.toml: price.currency \`XYZ\` isn't an ISO 4217 code`,
    ]);
});

test('each author of a listing has a folder, which holds its own files alone', () => {
    assert.deepEqual(problemsOf(listingFolder()), [
        `${FOLDER}/listing.toml: its author \`ada\` has no authors/ada/author.toml`,
    ]);
    assert.deepEqual(problemsOf({ ...listed, 'authors/ada/avatar.webp': webp(400, 400) }), [
        'authors/ada/avatar.webp: it is 400×400, and an avatar is 512×512',
    ]);
    const { 'authors/ada/avatar.webp': _, ...withoutAvatar } = listed;
    assert.deepEqual(problemsOf(withoutAvatar), []);
    assert.match(problemsOf({ ...listed, 'authors/ada/photo.jpg': 'x' }).join(), /photo\.jpg: it isn't one of/);
    const other = { 'authors/bob/author.toml': authorFolder['authors/ada/author.toml'] ?? '' };
    assert.deepEqual(problemsOf(other), ['authors/bob/author.toml: its login is `ada`']);
});

test('a folder is named by its ID or login, and holds its TOML file', () => {
    assert.match(problemsOf({ 'listings/Link-Checker/listing.toml': exampleListing }).join(), /named by its ID/);
    assert.match(problemsOf({ 'authors/Ada/author.toml': '' }).join(), /named by their GitHub login/);
    assert.deepEqual(problemsOf({ [`${FOLDER}/cover-light.webp`]: mediaFile('cover') }), [
        `${FOLDER}/listing.toml: it's missing`,
    ]);
    assert.match(problemsOf({ 'listings/link-checker.toml': exampleListing }).join(), /holds a folder for each/);
});

test('a package is listed once', () => {
    const other = exampleListing.replace('id = "link-checker"', 'id = "links"');
    const files = { ...listed, ...listingFolder('links', other) };
    assert.match(problemsOf(files).join(), /`halogen-link-checker` is already listed as `link-checker`/);
});
