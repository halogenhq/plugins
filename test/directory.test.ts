import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readDirectory } from '../src/directory.ts';
import type { Files } from '../src/files.ts';
import { authorFolder, exampleCover, exampleListing, listingFolder, mediaFile, png, webp } from './support.ts';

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
const COVER = `${FOLDER}/cover-light.webp`;
const LIGHT = `${FOLDER}/screenshots/report-light.webp`;
const DARK = `${FOLDER}/screenshots/report-dark.webp`;
const listed = { ...listingFolder(), ...authorFolder };

test("the guide's listing and its author are read", () => {
    const { listings, authors, problems } = readDirectory(filesOf(listed));
    assert.deepEqual(problems, []);
    assert.deepEqual([...listings.keys()], ['link-checker']);
    assert.equal(authors.get('ada')?.name, 'Ada Okafor');
});

test('a listing holds the images that it names, and nothing else', () => {
    const { [LIGHT]: _, ...missing } = listed;
    assert.deepEqual(problemsOf(missing), [`${LIGHT}: it's missing`]);
    const extra = problemsOf({ ...listed, [COVER]: mediaFile('cover'), [`${FOLDER}/notes.toml`]: '' });
    assert.equal(extra.length, 2);
    assert.match(
        extra.join(),
        /cover-light\.webp: it isn't one of the folder's files.*the cover if it has `\[cover\]`/,
    );
    assert.match(extra.join(), /notes\.toml: it isn't one of the folder's files/);
});

test("a cover is the author's choice, in its own size", () => {
    const covered = { ...listed, ...listingFolder('link-checker', `${exampleListing}\n${exampleCover}`) };
    assert.deepEqual(problemsOf({ ...covered, [COVER]: mediaFile('cover') }), []);
    assert.deepEqual(problemsOf(covered), [`${COVER}: it's missing`]);
    assert.deepEqual(problemsOf({ ...covered, [COVER]: png(1600, 1000) }), [
        `${COVER}: it isn't a WebP image: convert it to WebP`,
    ]);
});

test('a dark variant is optional, and has the size of the light one', () => {
    assert.deepEqual(problemsOf({ ...listed, [DARK]: mediaFile('desktop') }), []);
    assert.deepEqual(problemsOf({ ...listed, [DARK]: webp(2880, 1800) }), [
        `${DARK}: it is 2880×1800, and its light variant is 1440×900: give both one size`,
    ]);
    const { [LIGHT]: _, ...rest } = listed;
    assert.deepEqual(problemsOf({ ...rest, [DARK]: mediaFile('desktop') }), [`${LIGHT}: it's missing`]);
});

test("the schema's rules across screenshots", () => {
    const twice = `${exampleListing}\n${/\[\[screenshots\]\][^]*/.exec(exampleListing)?.[0]}`;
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
        .replace('[[screenshots]]', '[theme]\ncontract = 1\n\n[[screenshots]]');
    const problems = problemsOf({ ...listingFolder('link-checker', theme), ...authorFolder }).join();
    assert.match(problems, /a theme's screenshots are dashboard, list, form, and it lacks dashboard, list, form/);
    assert.match(problems, /report-dark\.webp: it's missing/);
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
    assert.deepEqual(problemsOf({ [COVER]: mediaFile('cover') }), [`${FOLDER}/listing.toml: it's missing`]);
    assert.match(problemsOf({ 'listings/link-checker.toml': exampleListing }).join(), /holds a folder for each/);
});

test('a package is listed once', () => {
    const other = exampleListing.replace('id = "link-checker"', 'id = "links"');
    const files = { ...listed, ...listingFolder('links', other) };
    assert.match(problemsOf(files).join(), /`halogen-link-checker` is already listed as `link-checker`/);
});
