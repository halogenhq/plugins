import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import semver from 'semver';

// The versions that a Composer constraint matches, oldest first, as Composer itself reads the constraint. It gets the
// versions from here and asks no registry.
export function matchingVersions(constraint: string, versions: string[]): string[] {
    if (versions.length === 0) {
        return [];
    }
    const name = 'directory/checked';
    const folder = mkdtempSync(join(tmpdir(), 'composer-'));
    try {
        const listed = versions.map((version) => ({ name, version, type: 'metapackage' }));
        const manifest = {
            name: 'directory/constraint',
            version: '1.0.0',
            repositories: [{ type: 'package', package: listed }, { 'packagist.org': false }],
        };
        writeFileSync(join(folder, 'composer.json'), JSON.stringify(manifest));
        const flags = ['--available', '--format=json', '--no-interaction', '--no-plugins', '--no-scripts'];
        const { status, stdout, stderr, error } = spawnSync('composer', ['show', ...flags, '--', name, constraint], {
            cwd: folder,
            encoding: 'utf8',
            env: { ...process.env, COMPOSER_DISABLE_NETWORK: '1' },
            maxBuffer: 50_000_000,
        });
        if (error) {
            throw error;
        }
        if (status === 0) {
            return (JSON.parse(stdout) as { versions: string[] }).versions.sort(semver.compare);
        }
        if (stderr.includes(`Package "${name}" not found`)) {
            return [];
        }
        throw new Error(`Composer can't read the constraint ${JSON.stringify(constraint)}: ${stderr.trim()}`);
    } finally {
        rmSync(folder, { recursive: true });
    }
}
