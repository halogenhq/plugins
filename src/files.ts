import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const ADVISORIES = 'advisories.toml';
// What core ships, which the maintainers keep and no listing's pull request touches.
export const BUILT_IN = 'built-in.toml';
export const LISTINGS = 'listings';
export const AUTHORS = 'authors';
// Git keeps no empty folder.
const PLACEHOLDERS = [`${LISTINGS}/.gitkeep`, `${AUTHORS}/.gitkeep`];

export interface File {
    path: string;
    plain: boolean;
    size: number;
    read(): Buffer;
}

export type Files = Map<string, File>;

export function isDirectoryData(path: string): boolean {
    const folder = [LISTINGS, AUTHORS].some((root) => path.startsWith(`${root}/`));
    return path === ADVISORIES || (folder && !PLACEHOLDERS.includes(path));
}

// Read from git's objects, so that nothing of a pull request is ever written to the disk.
export function filesOfTree(root: string, tree: string): Files {
    const files: Files = new Map();
    const listed = git(root, 'ls-tree', '-r', '-l', '-z', tree, '--', ADVISORIES, `${LISTINGS}/`, `${AUTHORS}/`);
    for (const entry of listed.split('\0')) {
        const [, mode, object, size, path] = /^(\d+) \w+ ([0-9a-f]+) +(\d+|-)\t(.+)$/s.exec(entry) ?? [];
        if (mode && object && path && !PLACEHOLDERS.includes(path)) {
            files.set(path, { path, plain: mode === '100644', size: Number(size), read: () => blob(root, object) });
        }
    }
    return files;
}

export function filesOfDisk(root: string): Files {
    const files: Files = new Map();
    const paths = [LISTINGS, AUTHORS].flatMap((folder) =>
        existsSync(join(root, folder))
            ? readdirSync(join(root, folder), { recursive: true }).map((name) => `${folder}/${name}`)
            : [],
    );
    for (const path of [ADVISORIES, ...paths]) {
        const stat = lstatSync(join(root, path));
        if (!stat.isDirectory() && !PLACEHOLDERS.includes(path)) {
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

// The day that a file reached the checkout's branch, by the merge that brought it, from a history that isn't shallow.
export function firstAdded(root: string, path: string): string | undefined {
    const days = git(root, 'log', '--first-parent', '--diff-filter=A', '--format=%cs', '--', path).trim().split('\n');
    return days.at(-1) || undefined;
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
