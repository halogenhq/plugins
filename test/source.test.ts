import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';

import { findSource } from '../src/source.ts';

const root = mkdtempSync(join(tmpdir(), 'plugins-'));
after(() => rmSync(root, { recursive: true }));

const files = {
    'Cargo.toml':
        '[workspace]\nmembers = ["rust"]\nresolver = "3"\n\n[workspace.dependencies]\nhalogen = { version = "0.4", default-features = false }\n',
    'rust/Cargo.toml':
        '[package]\nname = "halogen-link-checker"\nversion = "0.1.0"\nedition = "2024"\n\n[dependencies]\nhalogen.workspace = true\n\n[dev-dependencies]\nhalogen = { workspace = true, features = ["contract-checks"] }\n',
    'rust/src/lib.rs': '',
    'go/go.mod': 'module github.com/acme/halogen-link-checker/go\n\ngo 1.27\n\nrequire halogenhq.dev/halogen v0.4.0\n',
    'php/composer.json': '{"name": "acme/halogen-link-checker", "require": {"halogen/halogen": "^0.6"}}',
    'php/example/composer.json': '{"name": "acme/example"}',
    'go/example/go.mod': 'module github.com/acme/halogen-link-checker/go/example\n\ngo 1.27\n',
};
for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
}
execFileSync('git', ['init', '--quiet'], { cwd: root });
execFileSync('git', ['add', '--all'], { cwd: root });

test('a package is found by its name wherever the repository keeps it', () => {
    assert.deepEqual(findSource(root, 'go', 'github.com/acme/halogen-link-checker/go'), {
        directory: 'go',
        halogen: 'v0.4.0',
    });
    assert.throws(() => findSource(root, 'go', 'github.com/acme/halogen-other/go'), /has no go\.mod of/);
    assert.throws(() => findSource(root, 'go', 'github.com/acme/halogen-link-checker/go/example'), /doesn't depend on/);
});

test("a Composer package's requirement is its composer.json's", () => {
    assert.deepEqual(findSource(root, 'php', 'acme/halogen-link-checker'), { directory: 'php', halogen: '^0.6' });
    assert.throws(() => findSource(root, 'php', 'acme/example'), /doesn't depend on/);
});

test("a crate's requirement may come from its workspace", () => {
    assert.deepEqual(findSource(root, 'rust', 'halogen-link-checker'), { directory: 'rust', halogen: '^0.4' });
});
