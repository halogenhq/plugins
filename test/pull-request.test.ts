import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

import { checkPullRequest, readChange, type Change } from '../src/pull-request.ts';
import { exampleListing as valid, missing, ok, png, published, registriesOf, type Answer } from './support.ts';

const LISTING = 'listings/link-checker.toml';
const IMAGE = 'listings/link-checker.png';
const listed = { [LISTING]: valid, [IMAGE]: png(1600, 900) };
const roots: string[] = [];

after(() => {
    for (const root of roots) {
        rmSync(root, { recursive: true });
    }
});

function pullRequest(
    base: Record<string, string | Buffer>,
    change: (root: string) => void,
    advance: (root: string) => void = () => {},
): Change {
    const root = mkdtempSync(join(tmpdir(), 'plugins-'));
    roots.push(root);
    const git = (...args: string[]) =>
        execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], {
            cwd: root,
            encoding: 'utf8',
            env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
        }).trim();
    const commit = (message: string) => {
        git('add', '--all');
        git('commit', '--quiet', '--allow-empty', '--message', message);
        return git('rev-parse', 'HEAD');
    };
    git('init', '--quiet', '--initial-branch=main');
    write(root, { 'advisories.toml': '', 'README.md': 'Plugins', 'listings/.gitkeep': '', ...base });
    commit('base');
    git('switch', '--quiet', '--create', 'change');
    change(root);
    const head = commit('change');
    // The check runs on a checkout of main, where the head is objects alone.
    git('switch', '--quiet', 'main');
    advance(root);
    return readChange(root, commit('advance'), head);
}

function write(root: string, files: Record<string, string | Buffer>): void {
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), content);
    }
}

function messages(change: Change): string[] {
    return change.problems.map(({ file, message }) => `${file}: ${message}`);
}

async function check(change: Change, login = 'ada', answers: Record<string, Answer> = {}): Promise<string> {
    const { problems } = await checkPullRequest(change, login, registriesOf({ ...published(), ...answers }));
    return problems.map(({ message }) => message).join('\n');
}

test('an author adds a listing', async () => {
    const change = pullRequest({}, (root) => write(root, listed));
    assert.deepEqual(messages(change), []);
    assert.deepEqual(change.ids, ['link-checker']);
    assert.equal(await check(change), '');
    assert.match(await check(change, 'eve'), /@eve isn't one of the owners/);
});

test('a pull request that leaves the data alone has nothing to check', async () => {
    const change = pullRequest(listed, (root) => write(root, { 'README.md': 'The plugins' }));
    assert.deepEqual(change.ids, []);
    assert.equal(await check(change, 'eve'), '');
});

test('a pull request that changes the data changes nothing else', () => {
    const change = pullRequest({}, (root) => write(root, { ...listed, '.github/workflows/build.yml': 'on: push' }));
    assert.deepEqual(messages(change), [
        '.github/workflows/build.yml: a pull request that changes the listings changes nothing else',
    ]);
    const moved = pullRequest(listed, (root) => renameSync(join(root, IMAGE), join(root, 'image.png')));
    assert.match(messages(moved).join(), /image\.png: a pull request that changes the listings/);
});

test("what main gained since isn't the pull request's, and a conflict is refused", () => {
    const readme = (root: string) => write(root, { 'README.md': 'The plugins' });
    const behind = pullRequest({}, (root) => write(root, listed), readme);
    assert.deepEqual(messages(behind), []);
    assert.deepEqual(behind.ids, ['link-checker']);
    const conflict = pullRequest(
        listed,
        (root) => write(root, { [LISTING]: valid.replace('Finds', 'Lists') }),
        (root) => write(root, { [LISTING]: valid.replace('Finds', 'Shows') }),
    );
    assert.deepEqual(messages(conflict), [': it conflicts with main']);
});

test("a link, an executable or another file isn't read", () => {
    const link = pullRequest({}, (root) => {
        write(root, { [IMAGE]: png(1600, 900) });
        symlinkSync('/etc/passwd', join(root, LISTING));
    });
    assert.ok(messages(link).includes(`${LISTING}: it isn't a plain file`));
    const other = pullRequest(listed, (root) =>
        write(root, { 'listings/a/b.toml': valid, 'listings/x.svg': '<svg/>' }),
    );
    assert.equal(messages(other).filter((message) => message.includes('listings/ holds')).length, 2);
});

test('a file over its limit is refused before it is read', () => {
    const change = pullRequest({}, (root) =>
        write(root, { ...listed, [LISTING]: `# ${'x'.repeat(10_000)}\n${valid}` }),
    );
    assert.match(messages(change).join(), /over the limit of 10000/);
});

test("a listing has its file's ID, one image, and packages of its own", () => {
    const renamed = pullRequest({}, (root) =>
        write(root, { 'listings/other.toml': valid, 'listings/other.png': png(1600, 900) }),
    );
    assert.deepEqual(messages(renamed), ['listings/other.toml: its ID is `link-checker`']);
    const bare = pullRequest({}, (root) => write(root, { [LISTING]: valid }));
    assert.match(messages(bare).join(), /needs one image beside it/);
    const two = pullRequest(listed, (root) =>
        write(root, {
            'listings/acme-halogen-links.toml': valid
                .replace('id = "link-checker"', 'id = "acme-halogen-links"')
                .replace('crate = "halogen-link-checker"', 'crate = "acme-halogen-links"'),
            'listings/acme-halogen-links.png': png(1600, 900),
        }),
    );
    assert.match(messages(two).join(), /is already listed as/);
});

test('only an owner changes or removes a listing, by what main says', async () => {
    const taken = valid
        .replace('authors = ["ada"]', 'authors = ["eve"]')
        .replace(/crate = .*/, 'crate = "eve-halogen-x"');
    const hijack = pullRequest(listed, (root) => write(root, { [LISTING]: taken }));
    assert.match(messages(hijack).join(), /the ID of `eve-halogen-x`/);
    const edit = pullRequest(listed, (root) => write(root, { [LISTING]: valid.replace('Finds', 'Lists') }));
    assert.equal(await check(edit), '');
    assert.match(await check(edit, 'eve'), /@eve isn't one of the owners/);
    const removal = pullRequest(listed, (root) => {
        rmSync(join(root, LISTING));
        rmSync(join(root, IMAGE));
    });
    assert.deepEqual(removal.ids, ['link-checker']);
    assert.equal(await check(removal), '');
    assert.match(await check(removal, 'eve'), /@eve isn't one of the owners/);
});

test("a change of the image alone checks the listing's owner", async () => {
    const change = pullRequest(listed, (root) => write(root, { [IMAGE]: png(3200, 1800) }));
    assert.deepEqual(change.ids, ['link-checker']);
    assert.match(await check(change, 'eve'), /@eve isn't one of the owners/);
});

test('an abandoned plugin only has to keep its packages', async () => {
    const abandoned = valid.replace('authors = ["ada"]', 'authors = ["ada"]\nabandoned = true');
    const docs = { 'https://acme.example.com/link-checker': missing };
    const change = pullRequest(listed, (root) => write(root, { [LISTING]: abandoned }));
    assert.equal(await check(change, 'ada', docs), '');
    const added = pullRequest({}, (root) => write(root, { ...listed, [LISTING]: abandoned }));
    assert.match(await check(added), /only a listed plugin can be marked as abandoned/);
});

test("main's own problems don't fail a pull request that leaves them alone", () => {
    const change = pullRequest({ 'listings/broken.toml': 'id = ' }, (root) => write(root, listed));
    assert.deepEqual(messages(change), []);
});

test('an advisory is checked in a pull request of its own', () => {
    const change = pullRequest({}, (root) => write(root, { 'advisories.toml': '[[advisory]]\nid = "1"' }));
    assert.match(messages(change).join(), /advisories\.toml: /);
});

test('a missing answer from a registry stops the check', async () => {
    const change = pullRequest({}, (root) => write(root, listed));
    const down = { 'https://index.crates.io/ha/lo/halogen-link-checker': { status: 500, body: '' } };
    await assert.rejects(check(change, 'ada', down), /answered 500/);
    assert.equal(await check(change, 'ada', { 'https://unused.example.com': ok('') }), '');
});
