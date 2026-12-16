import { ADVISORIES, changedPaths, filesOfTree, isDirectoryData, mergeTree } from './files.ts';
import { listingId, readDirectory, type Directory, type Problem } from './directory.ts';
import { packagesOf } from './names.ts';
import { checkListing, ownerProblems } from './packages.ts';
import type { Registries } from './registries.ts';

export interface Change {
    ids: string[];
    before: Directory;
    after: Directory;
    problems: Problem[];
}

export function readChange(root: string, base: string, head: string): Change {
    const before = readDirectory(filesOfTree(root, base));
    const tree = mergeTree(root, base, head);
    if (!tree) {
        return { ids: [], before, after: before, problems: [{ file: '', message: 'it conflicts with main' }] };
    }
    const changed = changedPaths(root, base, tree);
    const data = changed.filter(isDirectoryData);
    const after = readDirectory(filesOfTree(root, tree));
    const ids = [...new Set(data.map(listingId).filter((id) => id !== undefined))];

    // What the base already has wrong elsewhere isn't this change's.
    const problems = after.problems.filter(({ file, message }) => {
        const touched = file === ADVISORIES ? data.includes(file) : ids.includes(listingId(file) ?? '');
        return touched || !before.problems.some((known) => known.file === file && known.message === message);
    });
    if (data.length > 0 && data.length < changed.length) {
        const other = changed.find((path) => !isDirectoryData(path)) ?? '';
        problems.push({ file: other, message: 'a pull request that changes the listings changes nothing else' });
    }
    return { ids, before, after, problems };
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
        const file = `listings/${id}.toml`;
        const [old, listing] = [change.before.listings.get(id), change.after.listings.get(id)];
        if (!old && change.before.problems.some((problem) => problem.file === file)) {
            problems.push({
                file,
                message: "the directory's own copy can't be read, which a maintainer has to settle",
            });
            continue;
        }
        const found = old ? await ownerProblems(registries, old, login) : [];
        if (listing?.abandoned) {
            // Its packages can fail every other check by then, so they only have to stay the ones it was listed with.
            if (!old || JSON.stringify(packagesOf(old)) !== JSON.stringify(packagesOf(listing))) {
                found.push('only a listed plugin can be marked as abandoned, with the packages that it has');
            }
        } else if (listing) {
            const checked = await checkListing(registries, listing, login);
            found.push(...checked.problems);
            notices.push(...checked.notices.map((message) => ({ file, message })));
        }
        problems.push(...[...new Set(found)].map((message) => ({ file, message })));
    }
    return { problems, notices };
}
