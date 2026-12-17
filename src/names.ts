import type { Listing } from './toml.ts';

export type Edition = 'rust' | 'go';

const PACKAGE = /^([a-z0-9]+-)*halogen-[a-z0-9]+(-[a-z0-9]+)*$/;
const OFFICIAL = /official|halogenhq/i;

export function packagesOf(listing: Listing): { edition: Edition; name: string }[] {
    const { rust, go } = listing.editions;
    return [
        ...(rust ? [{ edition: 'rust' as const, name: rust.crate }] : []),
        ...(go ? [{ edition: 'go' as const, name: go.module }] : []),
    ];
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
            problems.push(`\`${path}\` suggests that the plugin is official`);
        }
    }
    if (OFFICIAL.test(name)) {
        problems.push(`the name \`${name}\` suggests that the plugin is official`);
    }
    // The panel serves its own files there, and each renderer's.
    if (id === 'halogen' || id.startsWith('halogen-')) {
        problems.push(`the ID \`${id}\` is taken by Halogen's own files, under /vendor/${id}/`);
    }
    if (SITE_PATHS.includes(id)) {
        problems.push(`the ID \`${id}\` is taken by a page of the directory's site, /plugins/${id}/`);
    }
    return problems;
}

// The site's pages beside the listings', which are /plugins/<id>/.
export const SITE_PATHS = ['advisories', 'built-in', 'compatibility', 'pagefind'];
