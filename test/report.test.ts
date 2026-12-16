import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

test("a pull request's text can't write a workflow command", () => {
    const script = `import { report } from './src/report.ts';
        report([{ file: 'listings/a,b.toml', message: 'x\\n::add-mask::y' }]);`;
    const run = () =>
        execFileSync(process.execPath, ['--input-type=module', '--eval', script], {
            cwd: new URL('..', import.meta.url),
            encoding: 'utf8',
            env: { ...process.env, GITHUB_ACTIONS: 'true' },
            stdio: 'pipe',
        });
    assert.throws(run, { status: 1, stdout: '::error file=listings/a%2Cb.toml::x%0A::add-mask::y\n' });
});
