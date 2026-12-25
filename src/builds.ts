import { parse } from 'yaml';

import { targetOf, type Mode } from './compatibility.ts';
import type { Problem } from './directory.ts';
import { packagesOf, startersOf, type Language } from './names.ts';
import { releaseOf } from './packages.ts';
import type { Change } from './pull-request.ts';
import { githubSlug, type Registries } from './registries.ts';

const WORKFLOW = '.github/workflows/compatibility.yml';
const CALLED = `halogenhq/plugins/${WORKFLOW}@`;

export interface Build {
    language: Language;
    package: string;
    plugin: string;
    renderers: string;
    version: string;
    mode: Mode;
}

export async function planBuilds(
    change: Change,
    registries: Registries,
): Promise<{ builds: Build[]; problems: Problem[] }> {
    const builds: Build[] = [];
    const problems = [...change.problems];
    for (const id of problems.length > 0 ? [] : change.ids) {
        const listing = change.after.listings.get(id);
        if (!listing || listing.abandoned) {
            continue;
        }
        const report = (message: string) => problems.push({ file: `listings/${id}/listing.toml`, message });
        const mode: Mode = listing.type;
        // A kit's application is checked from its repository, which listing.yml found public or not.
        for (const { language, repository } of startersOf(listing)) {
            const slug = githubSlug(repository);
            if (slug && (await registries.repository(slug))) {
                builds.push({ language, package: slug, plugin: '', renderers: '', version: '', mode });
            }
        }
        for (const { language, name } of packagesOf(listing)) {
            const { release } = await releaseOf(registries, language, name);
            if (!release) {
                // listing.yml says why, and a paid package that isn't public is listed as not checked.
                continue;
            }
            const slug = await repositoryOf(registries, language, name, release.version);
            const workflow = slug && (await registries.repositoryFile(slug, WORKFLOW));
            const call = workflow ? callOf(workflow, name, mode) : undefined;
            if (!call) {
                report(`the repository of \`${name}\` has no ${WORKFLOW} that calls the directory's check for it`);
                continue;
            }
            const build = { language, package: name, ...call, version: release.version };
            try {
                targetOf(build);
                builds.push(build);
            } catch (error) {
                report(`${WORKFLOW} of \`${name}\`: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
    }
    return { builds, problems };
}

// The names of the registries never meet, so the package alone finds the job.
// A plugin's job may ask for the mode `panel`, and any other is checked as its listing's type.
export function callOf(
    workflow: string,
    name: string,
    type: Mode,
): { plugin: string; renderers: string; mode: Mode } | undefined {
    let jobs: unknown;
    try {
        jobs = (parse(workflow) as { jobs?: unknown } | null)?.jobs;
    } catch {
        return undefined;
    }
    for (const job of Object.values(jobs ?? {}) as ({ uses?: unknown; with?: Record<string, unknown> } | null)[]) {
        if (typeof job?.uses === 'string' && job.uses.startsWith(CALLED) && job.with?.package === name) {
            const { plugin, renderers } = job.with;
            const mode = type === 'plugin' && job.with.mode === 'panel' ? 'panel' : type;
            return { plugin: String(plugin ?? ''), renderers: String(renderers ?? ''), mode };
        }
    }
    return undefined;
}

export async function repositoryOf(
    registries: Registries,
    language: Language,
    name: string,
    version: string,
): Promise<string | undefined> {
    const url = await {
        rust: async () => (await registries.crateRelease(name, version))?.repository,
        go: async () => (await registries.goOrigin(name, version))?.URL,
        php: async () =>
            (await registries.packageVersions(name))?.find((found) => found.version === version)?.source?.url,
    }[language]();
    return url ? githubSlug(url) : undefined;
}
