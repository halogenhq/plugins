import type { Listing } from './toml.ts';

export const LANGUAGES = ['rust', 'go'] as const;

export type Language = (typeof LANGUAGES)[number];

const PACKAGE = /^([a-z0-9]+-)*halogen-[a-z0-9]+(-[a-z0-9]+)*$/;
const OFFICIAL = /official|halogenhq/i;

// The crates and modules of a listing. A kit's languages are applications, which no registry holds.
export function packagesOf(listing: Listing): { language: Language; name: string }[] {
    return LANGUAGES.flatMap((language) => {
        const own = listing.languages[language];
        const name = own && ('crate' in own ? own.crate : 'module' in own ? own.module : undefined);
        return name ? [{ language, name }] : [];
    });
}

export function startersOf(listing: Listing): { language: Language; repository: string }[] {
    return LANGUAGES.flatMap((language) => {
        const own = listing.languages[language];
        return own && 'starter' in own ? [{ language, repository: own.starter }] : [];
    });
}

const SHARED_NAME: Record<Language, (name: string) => string> = {
    rust: (name) => name,
    go: (name) => {
        const path = name.replace(/\/v[0-9]+$/, '').replace(/\/go$/, '');
        return path.slice(path.lastIndexOf('/') + 1);
    },
};

export function sharedName(language: Language, name: string): string {
    return SHARED_NAME[language](name);
}

export function idOf(language: Language, name: string): string {
    return sharedName(language, name).replace(/^halogen-/, '');
}

export function nameProblems(listing: Listing): string[] {
    const { id, name } = listing;
    const problems: string[] = [];
    for (const { language, name: path } of packagesOf(listing)) {
        const shared = sharedName(language, path);
        if (!PACKAGE.test(shared)) {
            problems.push(`\`${path}\` isn't named \`<vendor>-halogen-<name>\` or \`halogen-<name>\``);
        } else if (idOf(language, path) !== id) {
            problems.push(`the ID of \`${path}\` is \`${idOf(language, path)}\`, not \`${id}\``);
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
