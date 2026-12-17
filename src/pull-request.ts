import { ADVISORIES, AUTHORS, changedPaths, filesOfTree, isDirectoryData, LISTINGS, mergeTree } from './files.ts';
import { folderOf, readDirectory, type Directory, type Problem } from './directory.ts';
import { packagesOf, startersOf } from './names.ts';
import { checkListing, ownerProblems } from './packages.ts';
import type { Registries } from './registries.ts';
import type { Listing } from './toml.ts';

export interface Change {
    // The listings and the authors whose folders it touches.
    ids: string[];
    logins: string[];
    before: Directory;
    after: Directory;
    problems: Problem[];
}

export function readChange(root: string, base: string, head: string): Change {
    const before = readDirectory(filesOfTree(root, base));
    const tree = mergeTree(root, base, head);
    if (!tree) {
        const problems = [{ file: '', message: 'it conflicts with main' }];
        return { ids: [], logins: [], before, after: before, problems };
    }
    const changed = changedPaths(root, base, tree);
    const data = changed.filter(isDirectoryData);
    const after = readDirectory(filesOfTree(root, tree));
    const folders = [...new Set(data.map(folderOf).filter((folder) => folder !== undefined))];
    const named = (root: string) =>
        folders.flatMap((folder) => (folder.startsWith(`${root}/`) ? [folder.slice(root.length + 1)] : []));

    // What the base already has wrong elsewhere isn't this change's.
    const problems = after.problems.filter(({ file, message }) => {
        const touched = file === ADVISORIES ? data.includes(file) : folders.includes(folderOf(file) ?? '');
        return touched || !before.problems.some((known) => known.file === file && known.message === message);
    });
    if (data.length > 0 && data.length < changed.length) {
        const other = changed.find((path) => !isDirectoryData(path)) ?? '';
        problems.push({ file: other, message: 'a pull request that changes the listings changes nothing else' });
    }
    return { ids: named(LISTINGS), logins: named(AUTHORS), before, after, problems };
}

// The pull request's commits are data here: nothing of them runs.
export async function checkPullRequest(
    change: Change,
    login: string,
    registries: Registries,
): Promise<{ problems: Problem[]; notices: Problem[] }> {
    const problems = [...change.problems];
    const notices: Problem[] = [];
    if (problems.length > 0) {
        return { problems, notices };
    }
    for (const id of change.ids) {
        const file = `${LISTINGS}/${id}/listing.toml`;
        const [old, listing] = [change.before.listings.get(id), change.after.listings.get(id)];
        if (!old && change.before.problems.some((problem) => folderOf(problem.file) === `${LISTINGS}/${id}`)) {
            problems.push({
                file,
                message: "the directory's own copy can't be read, which a maintainer has to settle",
            });
            continue;
        }
        const found = old ? await ownerProblems(registries, old, login) : [];
        if (listing?.abandoned) {
            // Its packages can fail every other check by then, so they only have to stay the ones it was listed with.
            if (!old || sourcesOf(old) !== sourcesOf(listing)) {
                found.push('only a listing of the directory can be marked as abandoned, with the packages that it has');
            }
        } else if (listing) {
            const checked = await checkListing(registries, listing, login);
            found.push(...checked.problems);
            notices.push(...checked.notices.map((message) => ({ file, message })));
        }
        problems.push(...[...new Set(found)].map((message) => ({ file, message })));
    }
    for (const author of change.logins) {
        // An organization's public members speak for it, as GitHub shows them to anyone.
        if (author !== login.toLowerCase() && !(await registries.isPublicMember(author, login))) {
            const message = `only @${author}, or a public member of the organization @${author}, changes it`;
            problems.push({ file: `${AUTHORS}/${author}/author.toml`, message });
        }
    }
    return { problems, notices };
}

function sourcesOf(listing: Listing): string {
    return JSON.stringify([packagesOf(listing), startersOf(listing)]);
}
