import assert from 'node:assert/strict';
import { test } from 'node:test';

import listingSchema from '../schema/listing.schema.json' with { type: 'json' };
import type { Facts } from '../src/facts.ts';
import { declaredReleases, type HalogenReleases } from '../src/compatibility.ts';
import { CATEGORY_NAMES, facetsOf, listingView } from '../src/site.ts';
import type { Advisory } from '../src/toml.ts';
import { GO, listingOf } from './support.ts';

const halogen: HalogenReleases = {
    rust: [
        { version: '0.3.0', published: '2026-12-15T00:00:00Z' },
        { version: '0.4.0', published: '2026-12-17T00:00:00Z' },
        { version: '0.4.1', published: '2026-12-18T00:00:00Z' },
    ],
    go: [],
};

const facts = (published: string, changes: Partial<NonNullable<Facts['rust']>> = {}): Facts => ({
    archived: false,
    rust: {
        crate: 'halogen-link-checker',
        latest: '0.2.0',
        license: 'MIT',
        repository: 'https://github.com/acme/halogen-link-checker',
        trusted_publishing: true,
        owners: ['ada'],
        versions: [
            { version: '0.1.0', published: '2026-12-01T00:00:00Z', halogen: '0.3', yanked: false },
            { version: '0.2.0', published, halogen: '0.4', yanked: false },
        ],
        ...changes,
    },
    go: null,
});

const rustOnly = listingOf({ editions: { rust: { crate: 'halogen-link-checker' } } });

test("every category of the listings' schema has a name", () => {
    assert.deepEqual(Object.keys(CATEGORY_NAMES), listingSchema.$defs.Category.enum);
});

test('a crate declares the releases in its range, and a module those from its least', () => {
    assert.deepEqual(declaredReleases('rust', '0.4', halogen.rust), ['0.4.0', '0.4.1']);
    assert.deepEqual(declaredReleases('rust', '>=0.3, <0.4.1', halogen.rust), ['0.3.0', '0.4.0']);
    const modules = [
        { version: 'v0.4.0', published: undefined },
        { version: 'v0.4.2', published: undefined },
    ];
    assert.deepEqual(declaredReleases('go', 'v0.4.1', modules), ['0.4.1', '0.4.2']);
});

test('a listing with no facts and no checks has nothing checked, and no badge but its editions', () => {
    const view = listingView(listingOf(), undefined, undefined, halogen, []);
    assert.deepEqual(view.badges, ['Rust', 'Go']);
    assert.deepEqual(view.labels, []);
    assert.deepEqual(
        view.health.filter(({ status }) => status !== 'not checked').map(({ criterion }) => criterion),
        ['No advisory on its latest release'],
    );
    assert.equal(view.score, 1);
    assert.deepEqual(
        view.editions.map(({ install }) => install),
        ['cargo add halogen-link-checker', `go get ${GO}`],
    );
    assert.deepEqual(facetsOf(view), {
        edition: ['Rust', 'Go'],
        renderer: [],
        kind: ['Plugin'],
        category: ['Operations'],
        pricing: ['Free'],
    });
});

test("the nightly check's results take the place of what a release declares", () => {
    const checks = { rust: { version: '0.2.0', halogen: { '0.4.1': { react: 'passed' as const } } } };
    const view = listingView(rustOnly, facts('2026-12-18T12:00:00Z'), checks, halogen, []);
    assert.deepEqual(view.editions[0]?.releases, [
        { halogen: '0.4.0', support: 'declared' },
        { halogen: '0.4.1', support: 'passed' },
    ]);
    assert.deepEqual(view.badges, ['Checked on Halogen 0.4', 'Rust', 'React', 'Provenance']);
    assert.equal(view.score, 5);
    assert.deepEqual(facetsOf(view).renderer, ['React']);

    const stale = listingView(
        rustOnly,
        facts('2026-12-18T12:00:00Z'),
        { rust: { ...checks.rust, version: '0.1.0' } },
        halogen,
        [],
    );
    assert.ok(
        stale.editions[0]?.releases.every(({ support }) => support === 'declared'),
        'a check of an older version',
    );
});

test('an advisory on the latest release and a release before two minors are labelled', () => {
    const advisory: Advisory = {
        id: 'HALOGEN-2026-0001',
        plugin: 'link-checker',
        summary: 'Reads another tenant’s links.',
        severity: 'high',
        url: 'https://github.com/acme/halogen-link-checker/security/advisories/1',
        affected: [{ introduced: '0.2.0', fixed: '0.2.1' }],
    };
    const view = listingView(rustOnly, facts('2026-12-10T00:00:00Z'), undefined, halogen, [advisory]);
    assert.deepEqual(view.labels, ['Advisory', 'Possibly unmaintained']);
    assert.equal(view.health.find(({ criterion }) => criterion.startsWith('No advisory'))?.status, 'missed');
    assert.equal(view.health.find(({ criterion }) => criterion.startsWith('A release since'))?.status, 'missed');

    const yanked = facts('2026-12-18T12:00:00Z', {
        versions: [{ version: '0.2.0', published: '2026-12-18T12:00:00Z', halogen: '0.4', yanked: true }],
    });
    assert.deepEqual(listingView(rustOnly, yanked, undefined, halogen, []).labels, ['Yanked']);
});
