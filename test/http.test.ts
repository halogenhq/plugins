import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Http } from '../src/http.ts';

function httpOf(statuses: (number | Error)[], token?: string) {
    const sent: { url: string; headers: Record<string, string> }[] = [];
    const slept: number[] = [];
    const http = new Http({
        token,
        sleep: (milliseconds) => Promise.resolve(slept.push(milliseconds)),
        fetch: (url, init) => {
            sent.push({ url: String(url), headers: init?.headers as Record<string, string> });
            const status = statuses.shift() ?? 200;
            return status instanceof Error
                ? Promise.reject(status)
                : Promise.resolve(new Response(status === 204 ? null : '{"a":1}', { status }));
        },
    });
    return { http, sent, slept };
}

test('a missing package is undefined', async () => {
    assert.equal(await httpOf([404]).http.json('https://pkg.go.dev/v1/module/x'), undefined);
    assert.equal(await httpOf([410]).http.text('https://proxy.golang.org/x/@v/v1.0.0.mod'), undefined);
});

test('a registry that fails for a moment is asked again', async () => {
    const { http, sent } = httpOf([503, new Error('reset'), 200]);
    assert.deepEqual(await http.json('https://index.crates.io/ha/lo/halogen'), { a: 1 });
    assert.equal(sent.length, 3);
});

test("a registry that stays down throws, so that it never reads as a package that doesn't exist", async () => {
    await assert.rejects(httpOf([500, 429, 500]).http.json('https://pkg.go.dev/v1/module/x'), /answered 500/);
    const { http, sent } = httpOf([403]);
    await assert.rejects(http.json('https://api.github.com/repos/a/b'), /answered 403/);
    assert.equal(sent.length, 1);
});

test("crates.io's API gets one request a second, and its index isn't held back", async () => {
    const { http, slept } = httpOf([]);
    await http.json('https://crates.io/api/v1/crates/a');
    await http.json('https://crates.io/api/v1/crates/b');
    await http.json('https://index.crates.io/ha/lo/halogen');
    assert.deepEqual(slept, [1_000, 1_000]);
});

test('the same URL is asked once', async () => {
    const { http, sent } = httpOf([]);
    await http.json('https://crates.io/api/v1/crates/a');
    await http.json('https://crates.io/api/v1/crates/a');
    assert.equal(sent.length, 1);
});

test("GitHub's token goes to GitHub's API alone", async () => {
    const { http, sent } = httpOf([], 'secret');
    await http.json('https://api.github.com/repos/a/b');
    await http.isPublic('https://api.github.com.example.com/');
    await http.isPublic('https://acme.example.com/');
    assert.deepEqual(
        sent.map(({ headers }) => headers.authorization),
        ['Bearer secret', undefined, undefined],
    );
});
