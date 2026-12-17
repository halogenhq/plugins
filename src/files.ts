import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ADVISORIES = 'advisories.toml';
// What core ships, which the maintainers keep and no listing's pull request touches.
export const BUILT_IN = 'built-in.toml';
const LISTINGS = 'listings';
const PLACEHOLDER = `${LISTINGS}/.gitkeep`;

export interface File {
    path: string;
    plain: boolean;
    size: number;
    read(): Buffer;
}

export type Files = Map<string, File>;

export function isDirectoryData(path: string): boolean {
    return path === ADVISORIES || (path.startsWith(`${LISTINGS}/`) && path !== PLACEHOLDER);
}

// Read from git's objects, so that nothing of a pull request is ever written to the disk.
export function filesOfTree(root: string, tree: string): Files {
    const files: Files = new Map();
    for (const entry of git(root, 'ls-tree', '-r', '-l', '-z', tree, '--', ADVISORIES, `${LISTINGS}/`).split('\0')) {
        const [, mode, object, size, path] = /^(\d+) \w+ ([0-9a-f]+) +(\d+|-)\t(.+)$/s.exec(entry) ?? [];
        if (mode && object && path && path !== PLACEHOLDER) {
            files.set(path, { path, plain: mode === '100644', size: Number(size), read: () => blob(root, object) });
        }
    }
    return files;
}

export function filesOfDisk(root: string): Files {
    const files: Files = new Map();
    const paths = readdirSync(join(root, LISTINGS), { recursive: true }).map((name) => `${LISTINGS}/${name}`);
    for (const path of [ADVISORIES, ...paths]) {
        const stat = lstatSync(join(root, path));
        if (!stat.isDirectory() && path !== PLACEHOLDER) {
            files.set(path, {
                path,
                plain: stat.isFile(),
                size: stat.size,
                read: () => readFileSync(join(root, path)),
            });
        }
    }
    return files;
}

export function mergeTree(root: string, base: string, head: string): string | undefined {
    try {
        return git(root, 'merge-tree', '--write-tree', '--no-messages', base, head).trim();
    } catch (error) {
        if ((error as { status?: number }).status === 1) {
            return undefined;
        }
        throw error;
    }
}

export function changedPaths(root: string, base: string, tree: string): string[] {
    return git(root, 'diff', '--name-only', '--no-renames', '--no-ext-diff', '-z', base, tree)
        .split('\0')
        .filter((path) => path !== '');
}

function git(root: string, ...args: string[]): string {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 50_000_000 });
}

function blob(root: string, object: string): Buffer {
    return execFileSync('git', ['cat-file', 'blob', object], { cwd: root, maxBuffer: 50_000_000 });
}
