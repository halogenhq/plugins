import type { ComposerPackage, Crate, Listing, Module } from './toml.ts';

export const LANGUAGES = ['rust', 'go', 'php'] as const;

export type Language = (typeof LANGUAGES)[number];

const PACKAGE = /^([a-z0-9]+-)*halogen-[a-z0-9]+(-[a-z0-9]+)*$/;
const OFFICIAL = /official|halogenhq/i;

// The crates, modules and Composer packages of a listing. A kit's languages are applications, which no registry holds.
export function packagesOf(listing: Listing): { language: Language; name: string }[] {
    return LANGUAGES.flatMap((language) => {
        const own = listing.languages[language];
        return own && !('starter' in own) ? [{ language, name: nameOf(own) }] : [];
    });
}

export function nameOf(own: Crate | Module | ComposerPackage): string {
    return 'crate' in own ? own.crate : 'module' in own ? own.module : own.package;
}

export function startersOf(listing: Listing): { language: Language; repository: string }[] {
    return LANGUAGES.flatMap((language) => {
        const own = listing.languages[language];
        return own && 'starter' in own ? [{ language, repository: own.starter }] : [];
    });
}

const SHARED_NAMES: Record<Language, (name: string) => string[]> = {
    rust: (name) => [name],
    go: (name) => {
        const path = name.replace(/\/v[0-9]+$/, '').replace(/\/go$/, '');
        return [path.slice(path.lastIndexOf('/') + 1)];
    },
    // Packagist keeps a vendor's names for that vendor, so `acme/halogen-seo` is what other registries call
    // `acme-halogen-seo` or, for a specific name, `halogen-seo`. Halogen's own vendor stands for the prefix.
    php: (name) => {
        const [vendor = '', project = ''] = name.split('/');
        if (vendor === 'halogen') {
            return [`halogen-${project}`];
        }
        return project.startsWith(`${vendor}-`) ? [project] : [`${vendor}-${project}`, project];
    },
};

// The names that a package may share with the other languages', the first by default.
export function sharedNames(language: Language, name: string): string[] {
    return SHARED_NAMES[language](name);
}

export function idOf(language: Language, name: string): string {
    return idsOf(language, name)[0]!;
}

// The plugin's ID in a panel, which is the listing's.
export function idsOf(language: Language, name: string): string[] {
    return sharedNames(language, name).map((shared) => shared.replace(/^halogen-/, ''));
}

const CONVENTION: Record<Language, string> = {
    rust: '`<vendor>-halogen-<name>` or `halogen-<name>`',
    go: '`<vendor>-halogen-<name>` or `halogen-<name>`',
    php: '`<vendor>/halogen-<name>`',
};

export function nameProblems(listing: Listing): string[] {
    const { id, name } = listing;
    const problems: string[] = [];
    for (const { language, name: path } of packagesOf(listing)) {
        const shared = sharedNames(language, path);
        const ids = idsOf(language, path);
        if (!shared.some((name) => PACKAGE.test(name))) {
            problems.push(`\`${path}\` isn't named ${CONVENTION[language]}`);
        } else if (!ids.includes(id)) {
            problems.push(`the ID of \`${path}\` is \`${ids.join('` or `')}\`, not \`${id}\``);
        }
        if (shared.some((name) => OFFICIAL.test(name))) {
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
