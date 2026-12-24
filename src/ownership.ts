import type { Language } from './names.ts';
import { githubSlug, type Registries } from './registries.ts';

export async function ownershipProblem(
    registries: Registries,
    language: Language,
    name: string,
    version: string,
    login: string,
): Promise<string | undefined> {
    return {
        rust: () => crateProblem(registries, name, login),
        go: () => moduleProblem(registries, name, version, login),
        php: () => packageProblem(registries, name, version, login),
    }[language]();
}

async function crateProblem(registries: Registries, name: string, login: string): Promise<string | undefined> {
    const owners = await registries.crateOwners(name);
    // crates.io's usernames are its own: one that isn't the linked GitHub login belongs to someone else there.
    const owned = owners.some((owner) => {
        return owner.kind === 'user' && owner.github_username_matches === true && same(owner.login, login);
    });
    return owned ? undefined : `@${login} isn't one of the owners of \`${name}\` on crates.io, by its own account`;
}

async function moduleProblem(
    registries: Registries,
    name: string,
    version: string,
    login: string,
): Promise<string | undefined> {
    const origin = await registries.goOrigin(name, version);
    const slug = origin && githubSlug(origin.URL);
    if (!slug) {
        return `\`${name}\` isn't served from a GitHub repository, which is where its owner is read`;
    }
    return repositoryProblem(registries, slug, origin.Subdir ?? '', login, 'the module');
}

// Packagist's maintainers have usernames of its own, which nothing ties to a GitHub login.
async function packageProblem(
    registries: Registries,
    name: string,
    version: string,
    login: string,
): Promise<string | undefined> {
    const source = (await registries.packageVersions(name))?.find((found) => found.version === version)?.source;
    const slug = source && githubSlug(source.url);
    if (!slug) {
        return `\`${name}\` isn't released from a GitHub repository, which is where its owner is read`;
    }
    return repositoryProblem(registries, slug, '', login, 'the package');
}

// A kit's starter is a repository, whose owner is read as a module's.
export async function starterProblem(registries: Registries, url: string, login: string): Promise<string | undefined> {
    const slug = githubSlug(url);
    return slug ? repositoryProblem(registries, slug, '', login, 'the repository') : `${url} isn't a GitHub repository`;
}

async function repositoryProblem(
    registries: Registries,
    slug: string,
    directory: string,
    login: string,
    what: string,
): Promise<string | undefined> {
    if (same((await registries.repository(slug))?.owner.login, login)) {
        return undefined;
    }
    // GitHub shows a repository's permissions only to who can push to it, but only they can write its code owners.
    for (const folder of ['.github/', '', 'docs/']) {
        const file = await registries.repositoryFile(slug, `${folder}CODEOWNERS`);
        if (file !== undefined) {
            return codeOwners(file, directory).some((owner) => same(owner, `@${login}`))
                ? undefined
                : `@${login} doesn't own ${slug}, and its ${folder}CODEOWNERS doesn't name them for ${what}`;
        }
    }
    return `@${login} doesn't own ${slug}, and it has no CODEOWNERS that names them`;
}

// The last line that matches wins, as GitHub reads the file.
export function codeOwners(file: string, directory = ''): string[] {
    const patterns = ['*', ...(directory ? [`/${directory}/`, `${directory}/`, `/${directory}`] : [])];
    const lines = file.split('\n').map((line) =>
        line
            .replace(/(^|\s)#.*/, '')
            .trim()
            .split(/\s+/),
    );
    return lines.findLast(([pattern]) => pattern !== undefined && patterns.includes(pattern))?.slice(1) ?? [];
}

function same(one: string | undefined, other: string): boolean {
    return one?.toLowerCase() === other.toLowerCase();
}
