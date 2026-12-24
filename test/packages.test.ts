import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isOpenSource } from '../src/license.ts';
import { codeOwners } from '../src/ownership.ts';
import { checkListing, goRequirement, ownerProblems } from '../src/packages.ts';
import {
    GO,
    indexLine,
    listingOf,
    missing,
    ok,
    packagist,
    PAID,
    PHP,
    published,
    registriesOf,
    type Answer,
} from './support.ts';

const INDEX = 'https://index.crates.io/ha/lo/halogen-link-checker';
const CRATE = 'https://crates.io/api/v1/crates/halogen-link-checker';
const REPOSITORY = 'https://api.github.com/repos/acme/halogen-link-checker';

async function problemsOf(answers: Record<string, Answer>, login = 'ada', listing = listingOf()): Promise<string> {
    return (await checkListing(registriesOf({ ...published(), ...answers }), listing, login)).problems.join('\n');
}

test('a listing whose packages keep the rules has no problem', async () => {
    assert.equal(await problemsOf({}), '');
});

test('a package is published, with a version that is left', async () => {
    assert.match(await problemsOf({ [INDEX]: missing }), /crates\.io has no `halogen-link-checker`/);
    const yanked = ok(indexLine('0.2.0', { yanked: true }));
    assert.match(await problemsOf({ [INDEX]: yanked }), /every version of `halogen-link-checker` is yanked/);
    const deprecated = ok({ path: GO, version: 'v0.2.1', deprecated: true, retracted: false });
    assert.match(
        await problemsOf({ [`https://pkg.go.dev/v1/module/${GO}?licenses=true`]: deprecated }),
        /is deprecated/,
    );
    const untagged = ok({ items: null, total: 0 });
    assert.match(await problemsOf({ [`https://pkg.go.dev/v1/versions/${GO}`]: untagged }), /has no tagged version/);
});

test('a package depends on Halogen', async () => {
    const other = ok(indexLine('0.2.0').replace('"halogen"', '"serde"'));
    assert.match(await problemsOf({ [INDEX]: other }), /0\.2\.0 doesn't depend on `halogen`/);
    const mod = ok(`module ${GO}\n\ngo 1.27\n`);
    assert.match(await problemsOf({ [`https://proxy.golang.org/${GO}/@v/v0.2.1.mod`]: mod }), /doesn't require/);
});

test('a Composer package is on Packagist, required Halogen, and is owned through its repository', async () => {
    const php = listingOf({ languages: { php: { package: PHP } } });
    const release = {
        version: '0.2.0',
        license: ['MIT'],
        require: { 'halogen/halogen': '^0.6' },
        source: { type: 'git', url: 'https://github.com/acme/halogen-link-checker.git', reference: 'a' },
    };
    const found = (changes: Record<string, unknown>) =>
        problemsOf(packagist(PHP, { ...release, ...changes }), 'ada', php);
    assert.equal(await problemsOf({}, 'ada', php), '');
    assert.equal(await found({}), '');
    assert.match(
        await problemsOf({ [`https://repo.packagist.org/p2/${PHP}.json`]: missing }, 'ada', php),
        /Packagist has no `acme\/halogen-link-checker`/,
    );
    assert.match(await problemsOf(packagist(PHP), 'ada', php), /has no tag that is a semantic version/);
    assert.match(await found({ abandoned: true }), /is abandoned/);
    assert.match(await found({ require: { php: '^8.4' } }), /doesn't require `halogen\/halogen`/);
    assert.match(await found({ source: null }), /isn't released from a GitHub repository/);
    assert.match(
        await problemsOf({ [`${REPOSITORY}/contents/.github/CODEOWNERS`]: ok('* @ada') }, 'eve', php),
        /@eve doesn't own acme\/halogen-link-checker/,
    );
});

test("the packages' major and minor agree", async () => {
    const url = `${CRATE}/0.3.0`;
    const answers = { [INDEX]: ok(indexLine('0.3.0')), [url]: ok({ version: { license: 'MIT' } }) };
    assert.match(await problemsOf(answers), /latest releases are 0\.3\.0 and v0\.2\.1/);
});

test('only an owner of each package lists it', async () => {
    const problems = await problemsOf({ [`${REPOSITORY}/contents/.github/CODEOWNERS`]: ok('* @ada') }, 'eve');
    assert.match(problems, /@eve isn't one of the owners of `halogen-link-checker` on crates\.io/);
    assert.match(problems, /@eve doesn't own acme\/halogen-link-checker/);
});

test("a crates.io name that isn't the linked GitHub login, or a team's, owns nothing", async () => {
    for (const owner of [
        { kind: 'user', login: 'ada', github_username_matches: false },
        { kind: 'user', login: 'ada' },
        { kind: 'team', login: 'ada', github_username_matches: true },
    ]) {
        assert.match(await problemsOf({ [`${CRATE}/owners`]: ok({ users: [owner] }) }), /isn't one of the owners/);
    }
});

test("an organization's module is owned through its CODEOWNERS", async () => {
    const answers = {
        [REPOSITORY]: ok({ full_name: 'acme/halogen-link-checker', private: false, owner: { login: 'acme' } }),
        [`${REPOSITORY}/contents/.github/CODEOWNERS`]: missing,
        [`${REPOSITORY}/contents/CODEOWNERS`]: ok('* @acme/team\n/go/ @Ada\n'),
    };
    assert.equal(await problemsOf(answers), '');
    assert.match(
        await problemsOf({ ...answers, [`${REPOSITORY}/contents/CODEOWNERS`]: ok('*.md @ada') }),
        /doesn't name them for the module/,
    );
});

test('the last matching line of CODEOWNERS wins', () => {
    assert.deepEqual(codeOwners('* @ada\n/go/ @bob # @eve\n', 'go'), ['@bob']);
    assert.deepEqual(codeOwners('/go/ @bob\n* @ada\n', 'go'), ['@ada']);
    assert.deepEqual(codeOwners('# * @eve\n* @ada @bob\n'), ['@ada', '@bob']);
    assert.deepEqual(codeOwners('/go/ @bob\n'), []);
    assert.deepEqual(codeOwners('* @ada\n/go/\n', 'go'), []);
});

test('a free plugin has a license that the OSI approves', async () => {
    const answers = { [`${CRATE}/0.2.0`]: ok({ version: { license: 'BUSL-1.1' } }) };
    assert.match(await problemsOf(answers), /needs a license that the OSI approves .* and has BUSL-1\.1/);
    const paid = listingOf({ price: PAID });
    assert.equal(await problemsOf(answers, 'ada', paid), '');
});

test('an SPDX expression is open source when a host can choose an approved license', () => {
    assert.equal(isOpenSource('MIT OR Apache-2.0'), true);
    assert.equal(isOpenSource('MIT OR BUSL-1.1'), true);
    assert.equal(isOpenSource('MIT AND BUSL-1.1'), false);
    assert.equal(isOpenSource('MIT/Apache-2.0'), false);
    assert.equal(isOpenSource(''), false);
});

test('the repository and the docs are public', async () => {
    const hidden = ok({ full_name: 'acme/halogen-link-checker', private: true, owner: { login: 'ada' } });
    assert.match(await problemsOf({ [REPOSITORY]: hidden }), /its repository, .* isn't public/);
    const login: Answer = { status: 403, body: '' };
    assert.match(await problemsOf({ 'https://acme.example.com/link-checker': login }), /don't open for everyone/);
});

test("a paid package that isn't public is listed by its own author, and the checks say what they skip", async () => {
    const listing = listingOf({
        price: PAID,
        languages: { rust: { crate: 'halogen-link-checker' } },
    });
    const registries = registriesOf({ ...published(), [INDEX]: missing });
    const { problems, notices } = await checkListing(registries, listing, 'ada');
    assert.deepEqual(problems, []);
    assert.match(notices.join(), /its owner, its versions and its conformance aren't checked/);
    assert.match((await ownerProblems(registries, listing, 'eve')).join(), /@eve isn't among the authors/);
});

test("a kit's starter is its author's public repository, with a license that the OSI approves", async () => {
    const STARTER = 'https://api.github.com/repos/acme/newsroom-starter';
    const kit = listingOf({
        type: 'kit',
        languages: { rust: { starter: 'https://github.com/acme/newsroom-starter' } },
    });
    const repository = {
        full_name: 'acme/newsroom-starter',
        private: false,
        archived: false,
        owner: { login: 'ada' },
        license: { spdx_id: 'MIT' },
    };
    const answers = { [STARTER]: ok(repository) };
    assert.equal(await problemsOf(answers, 'ada', kit), '');
    assert.match(
        await problemsOf({ [STARTER]: ok({ ...repository, license: null }) }, 'ada', kit),
        /needs a license that the OSI approves for a free listing, and has none that GitHub knows/,
    );
    const unowned = Object.fromEntries(
        ['.github/', '', 'docs/'].map((folder) => [`${STARTER}/contents/${folder}CODEOWNERS`, missing]),
    );
    assert.match(await problemsOf({ ...answers, ...unowned }, 'eve', kit), /@eve doesn't own acme\/newsroom-starter/);
    assert.match(await problemsOf({ [STARTER]: missing }, 'ada', kit), /its starter, .* isn't a public repository/);

    const paid = { ...kit, price: PAID };
    const registries = registriesOf({ ...published(), [STARTER]: missing });
    const { problems, notices } = await checkListing(registries, paid, 'ada');
    assert.deepEqual(problems, []);
    assert.match(notices.join(), /isn't public: its owner and its build aren't checked/);
    assert.match((await ownerProblems(registries, paid, 'eve')).join(), /@eve isn't among the authors/);
});

test("a go.mod's requirement is read in both of its forms", () => {
    const module = 'halogenhq.dev/halogen';
    assert.equal(goRequirement(`require ${module} v0.4.0 // indirect\n`, module), 'v0.4.0');
    assert.equal(goRequirement(`require (\n\t${module}/x v0.1.0\n\t${module} v0.4.1\n)\n`, module), 'v0.4.1');
    assert.equal(goRequirement(`// ${module} v0.4.0\nreplace ${module} => ../halogen\n`, module), undefined);
});
