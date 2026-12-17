import type { Listing } from './toml.ts';

export type Edition = 'rust' | 'go';

const PACKAGE = /^([a-z0-9]+-)*halogen-[a-z0-9]+(-[a-z0-9]+)*$/;
const OFFICIAL = /official|halogenhq/i;

// The crates and modules of a listing. A kit's editions are applications, which no registry holds.
export function packagesOf(listing: Listing): { edition: Edition; name: string }[] {
    const { rust, go } = listing.editions;
    return [
        ...(rust && 'crate' in rust ? [{ edition: 'rust' as const, name: rust.crate }] : []),
        ...(go && 'module' in go ? [{ edition: 'go' as const, name: go.module }] : []),
    ];
}

export function startersOf(listing: Listing): { edition: Edition; repository: string }[] {
    return (['rust', 'go'] as const).flatMap((edition) => {
        const own = listing.editions[edition];
        return own && 'starter' in own ? [{ edition, repository: own.starter }] : [];
    });
}

export function sharedName(edition: Edition, name: string): string {
    if (edition === 'rust') {
        return name;
    }
    const path = name.replace(/\/v[0-9]+$/, '').replace(/\/go$/, '');
    return path.slice(path.lastIndexOf('/') + 1);
}

export function idOf(edition: Edition, name: string): string {
    return sharedName(edition, name).replace(/^halogen-/, '');
}

export function nameProblems(listing: Listing): string[] {
    const { id, name } = listing;
    const problems: string[] = [];
    for (const { edition, name: path } of packagesOf(listing)) {
        const shared = sharedName(edition, path);
        if (!PACKAGE.test(shared)) {
            problems.push(`\`${path}\` isn't named \`<vendor>-halogen-<name>\` or \`halogen-<name>\``);
        } else if (idOf(edition, path) !== id) {
            problems.push(`the ID of \`${path}\` is \`${idOf(edition, path)}\`, not \`${id}\``);
        }
        if (OFFICIAL.test(shared)) {
            problems.push(`\`${path}\` suggests that the listing is official`);
        }
    }
    // A kit's ID names no package, so it's checked itself.
    if (packagesOf(listing).length === 0 && OFFICIAL.test(id)) {
        problems.push(`the ID \`${id}\` suggests that the listing is official`);
    }
    if (OFFICIAL.test(name)) {
        problems.push(`the name \`${name}\` suggests that the listing is official`);
    }
    // The panel serves its own files there, and each renderer's.
    if (id === 'halogen' || id.startsWith('halogen-')) {
        problems.push(`the ID \`${id}\` is taken by Halogen's own files, under /vendor/${id}/`);
    }
    if (SITE_PATHS.includes(id)) {
        problems.push(`the ID \`${id}\` is taken by a page of the directory, halogenhq.dev/plugins/${id}`);
    }
    return problems;
}

// The directory's pages beside the listings', which are halogenhq.dev/plugins/<id>.
export const SITE_PATHS = ['authors'];
