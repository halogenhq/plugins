import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planChecks, recordChecks, resultOf } from '../src/checks.ts';
import { targetOf } from '../src/compatibility.ts';
import type { Check, Checks } from '../src/publish.ts';
import { GO, listingOf, missing, ok, packagist, PHP, published, registriesOf, type Answer } from './support.ts';

const REPOSITORY = 'https://api.github.com/repos/acme/halogen-link-checker';
const WORKFLOW = `${REPOSITORY}/contents/.github/workflows/compatibility.yml`;
const CHECK = 'halogenhq/plugins/.github/workflows/compatibility.yml@v2';
const NOW = new Date('2026-12-17T03:00:00Z');

function line(vers: string, deps: { name: string; req: string }[] = []): string {
    return JSON.stringify({ vers, yanked: false, deps: deps.map((dep) => ({ ...dep, kind: 'normal' })) });
}

function answers(changes: Record<string, Answer> = {}): Record<string, Answer> {
    const go = ['v0.4.0', 'v0.4.1'].map((version) => ({ modulePath: 'go.laravel.com', version, retracted: false }));
    return {
        ...published(),
        [`https://crates.io/api/v1/crates/halogen-link-checker/0.2.0`]: ok({
            version: { license: 'MIT', repository: 'https://github.com/acme/halogen-link-checker' },
        }),
        [WORKFLOW]: ok(
            [
                'jobs:',
                '  rust:',
                `    uses: ${CHECK}`,
                '    with: { language: rust, package: halogen-link-checker, plugin: "halogen_link_checker::LinkChecker" }',
                '  go:',
                `    uses: ${CHECK}`,
                `    with: { language: go, package: ${GO}, plugin: linkchecker.New, renderers: react }`,
            ].join('\n'),
        ),
        'https://index.crates.io/ha/lo/halogen': ok(
            [line('0.4.0', [{ name: 'laravel-rust', req: '^0.4.0' }]), line('0.5.0')].join('\n'),
        ),
        'https://index.crates.io/la/ra/laravel-rust': ok([line('0.4.0'), line('0.4.2')].join('\n')),
        'https://proxy.golang.org/halogenhq.dev/halogen/@v/v0.4.0.mod': ok('require go.laravel.com v0.4.0\n'),
        'https://pkg.go.dev/v1/versions/go.laravel.com': ok({ items: go, total: go.length }),
        ...changes,
    };
}

function run(changes: Partial<Check> = {}): Check {
    return {
        version: '0.2.0',
        halogen: '0.4.0',
        laravel: '0.4.0',
        renderers: ['react'],
        results: { sqlite: 'passed' },
        run: 'https://github.com/halogenhq/plugins/actions/runs/1/job/2',
        checked_at: '2026-12-16T03:00:00Z',
        ...changes,
    };
}

test("each listing's latest release is due on each Halogen it allows and each Laravel of it", async () => {
    const { planned } = await planChecks([listingOf()], {}, registriesOf(answers()), NOW);
    assert.deepEqual(
        planned.map(({ language, version, halogen, laravel }) => [language, version, halogen, laravel]),
        [
            ['rust', '0.2.0', '0.4.0', '0.4.0'],
            ['rust', '0.2.0', '0.4.0', '0.4.2'],
            ['go', 'v0.2.1', 'v0.4.0', 'v0.4.0'],
            ['go', 'v0.2.1', 'v0.4.0', 'v0.4.1'],
        ],
    );
    assert.deepEqual(planned[0], {
        language: 'rust',
        package: 'halogen-link-checker',
        plugin: 'halogen_link_checker::LinkChecker',
        renderers: '',
        version: '0.2.0',
        mode: 'plugin',
        halogen: '0.4.0',
        laravel: '0.4.0',
        record: 'link-checker.rust',
    });
});

test('a Composer package is due on the Halogen and Laravel that Composer allows it, and its run is recorded', async () => {
    const registries = registriesOf({
        ...published(),
        [WORKFLOW]: ok(
            `jobs:\n  php:\n    uses: ${CHECK}\n    with: { language: php, package: ${PHP}, plugin: 'Acme\\LinkChecker\\LinkChecker::make' }\n`,
        ),
        ...packagist(
            'halogen/halogen',
            { version: 'v0.7.0', require: { 'laravel/framework': '^14.0' } },
            { version: 'v0.6.0', require: { 'laravel/framework': '^13.47' } },
        ),
        ...packagist('laravel/framework', { version: 'v13.48.0' }, { version: 'v13.47.0' }, { version: 'v13.46.0' }),
    });
    const { planned } = await planChecks(
        [listingOf({ languages: { php: { package: PHP } } })],
        { 'link-checker': { php: [run({ halogen: '0.6.0', laravel: '13.47.0' })] } },
        registries,
        NOW,
    );
    assert.deepEqual(
        planned.map(({ version, halogen, laravel, record }) => [version, halogen, laravel, record]),
        [['0.2.0', '0.6.0', '13.48.0', 'link-checker.php']],
    );
});

test('a combination checked within the week waits, and the oldest go first', async () => {
    const checks: Checks = {
        'link-checker': {
            rust: [run(), run({ laravel: '0.4.2', checked_at: '2026-12-09T03:00:00Z' })],
        },
    };
    const { planned } = await planChecks(
        [listingOf({ languages: { rust: { crate: 'halogen-link-checker' } } })],
        checks,
        registriesOf(answers()),
        NOW,
    );
    assert.deepEqual(
        planned.map(({ laravel }) => laravel),
        ['0.4.2'],
    );
    const older = { 'link-checker': { rust: [run({ version: '0.1.0' })] } };
    const again = await planChecks(
        [listingOf({ languages: { rust: { crate: 'halogen-link-checker' } } })],
        older,
        registriesOf(answers()),
        NOW,
    );
    assert.equal(again.planned.length, 2);
});

test("a package that isn't public, an abandoned listing, or one without the workflow isn't checked", async () => {
    const hidden = await planChecks(
        [listingOf({ languages: { rust: { crate: 'halogen-link-checker' } } })],
        {},
        registriesOf(answers({ 'https://index.crates.io/ha/lo/halogen-link-checker': missing })),
        NOW,
    );
    assert.deepEqual(hidden.planned, []);
    assert.deepEqual(
        (await planChecks([listingOf({ abandoned: true })], {}, registriesOf(answers()), NOW)).planned,
        [],
    );
    const unwired = await planChecks([listingOf()], {}, registriesOf(answers({ [WORKFLOW]: missing })), NOW);
    assert.deepEqual(unwired.planned, []);
    assert.match(unwired.notices.join(), /has no workflow that calls the check/);
});

test('a kit is checked at the commit of its starter', async () => {
    const kit = listingOf({ type: 'kit', languages: { go: { starter: 'https://github.com/acme/newsroom-starter' } } });
    const head = 'https://api.github.com/repos/acme/newsroom-starter/commits/HEAD';
    const { planned } = await planChecks([kit], {}, registriesOf(answers({ [head]: ok('abc123') })), NOW);
    assert.deepEqual(planned, [
        {
            language: 'go',
            package: 'acme/newsroom-starter',
            plugin: '',
            renderers: '',
            version: '',
            mode: 'kit',
            halogen: '',
            laravel: '',
            record: 'link-checker.go',
        },
    ]);
    const checked = { 'link-checker': { go: [run({ version: 'abc123' })] } };
    assert.deepEqual(
        (await planChecks([kit], checked, registriesOf(answers({ [head]: ok('abc123') })), NOW)).planned,
        [],
    );
});

test("a run's result replaces its combination's last, and a newer release's drop the older one's", () => {
    const target = targetOf({
        language: 'rust',
        package: 'halogen-link-checker',
        plugin: 'halogen_link_checker::LinkChecker',
        renderers: '',
        version: '0.3.0',
    });
    const result = resultOf('link-checker.rust', target, {
        halogen: '0.4.0',
        laravel: '0.4.0',
        results: { sqlite: 'passed', postgres: 'failed' },
        run: 'https://github.com/halogenhq/plugins/actions/runs/3/job/4',
        at: new Date('2026-12-17T03:30:00.123Z'),
    });
    assert.deepEqual(result, {
        id: 'link-checker',
        language: 'rust',
        check: {
            version: '0.3.0',
            halogen: '0.4.0',
            laravel: '0.4.0',
            renderers: ['react'],
            results: { sqlite: 'passed', postgres: 'failed' },
            run: 'https://github.com/halogenhq/plugins/actions/runs/3/job/4',
            checked_at: '2026-12-17T03:30:00Z',
        },
    });
    assert.throws(() => resultOf('link-checker', target, { ...result.check, results: {}, at: NOW }), /`record`/);

    const before: Checks = {
        'link-checker': { rust: [run(), run({ version: '0.3.0', laravel: '0.4.2' }), run({ version: '0.3.0' })] },
        other: { go: [run()] },
    };
    const recorded = recordChecks(before, [result]);
    assert.deepEqual(recorded['link-checker']?.rust, [run({ version: '0.3.0', laravel: '0.4.2' }), result.check]);
    assert.deepEqual(recorded.other, before.other);
    assert.equal(before['link-checker']?.rust?.length, 3);
});
