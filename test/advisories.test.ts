import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { advisoryProblems } from '../src/advisories.ts';
import { exampleAdvisory } from './support.ts';

function entry(changes: Record<string, string> = {}): string {
    const fields: Record<string, string> = {
        id: '"HALOGEN-2026-0001"',
        plugin: '"link-checker"',
        summary: '"The report page shows the titles of records that the policy hides"',
        severity: '"high"',
        url: '"https://github.com/acme/halogen-link-checker/security/advisories/GHSA-xxxx-xxxx-xxxx"',
        affected: '[{ introduced = "0.2.0", fixed = "0.2.4" }]',
        ...changes,
    };
    return `[[advisory]]\n${Object.entries(fields)
        .map(([key, value]) => `${key} = ${value}\n`)
        .join('')}`;
}

function problemsOf(...entries: string[]): string[] {
    return advisoryProblems(Buffer.from(entries.join('\n')));
}

test("the repository's own file and the guide's advisory are valid", () => {
    assert.deepEqual(advisoryProblems(readFileSync(new URL('../advisories.toml', import.meta.url))), []);
    assert.deepEqual(problemsOf(exampleAdvisory), []);
});

test('one entry for each edition shares an ID', () => {
    const rust = entry({ editions: '["rust"]' });
    const go = entry({ editions: '["go"]', affected: '[{ fixed = "0.2.5" }]' });
    assert.deepEqual(problemsOf(rust, go), []);
    assert.deepEqual(problemsOf(rust, rust), ['HALOGEN-2026-0001 has more than one entry for the rust edition']);
});

test('an entry without editions covers both', () => {
    assert.deepEqual(problemsOf(entry(), entry({ editions: '["go"]' })), [
        'HALOGEN-2026-0001 has more than one entry for the go edition',
    ]);
});

test('the entries of an ID name one plugin', () => {
    const other = entry({ editions: '["go"]', plugin: '"other"' });
    assert.deepEqual(problemsOf(entry({ editions: '["rust"]' }), other), [
        'HALOGEN-2026-0001 names more than one plugin',
    ]);
});

test('a range ends after it starts', () => {
    const affected = '[{ introduced = "0.2.4", fixed = "0.2.4" }]';
    assert.deepEqual(problemsOf(entry({ affected })), ["HALOGEN-2026-0001 is fixed in 0.2.4, which isn't after 0.2.4"]);
});

test('ranges are in order and apart', () => {
    const apart = '[{ fixed = "0.2.4" }, { introduced = "0.3.0", fixed = "0.3.1" }, { introduced = "0.4.0" }]';
    assert.deepEqual(problemsOf(entry({ affected: apart })), []);
    for (const affected of [
        '[{ introduced = "0.3.0", fixed = "0.3.1" }, { fixed = "0.2.4" }]',
        '[{ introduced = "0.2.0" }, { introduced = "0.3.0" }]',
        '[{ introduced = "0.2.0", fixed = "0.3.1" }, { introduced = "0.3.0" }]',
    ]) {
        assert.deepEqual(problemsOf(entry({ affected })), ["HALOGEN-2026-0001's ranges overlap or aren't in order"]);
    }
});

// Rust's doctor refuses a whole file for a version that semver::Version can't parse, and Go's ignores build metadata.
test('a version is one that both doctors order the same', () => {
    for (const version of ['v0.2.4', '0.2', '0.02.4', '0.2.4+build', '0.2.4-01', '0.2.99999999999999999999', '']) {
        assert.notDeepEqual(problemsOf(entry({ affected: `[{ fixed = "${version}" }]` })), [], version);
    }
    assert.deepEqual(problemsOf(entry({ affected: '[{ fixed = "0.2.4-beta.1" }]' })), []);
});

test('an ID, a severity and an https URL are what the doctors show', () => {
    assert.notDeepEqual(problemsOf(entry({ id: '"HALOGEN-2026-1"' })), []);
    assert.notDeepEqual(problemsOf(entry({ severity: '"severe"' })), []);
    assert.notDeepEqual(problemsOf(entry({ url: '"http://acme.example.com"' })), []);
    assert.notDeepEqual(problemsOf(entry({ editions: '[]' })), []);
    assert.notDeepEqual(problemsOf(entry({ affected: '[]' })), []);
    assert.notDeepEqual(problemsOf(entry({ cvss: '9.8' })), []);
});
