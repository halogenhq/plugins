import { parse } from 'yaml';

import { targetOf } from './compatibility.ts';
import type { Problem } from './directory.ts';
import { packagesOf, type Edition } from './names.ts';
import { releaseOf } from './packages.ts';
import type { Change } from './pull-request.ts';
import { githubSlug, type Registries } from './registries.ts';

const WORKFLOW = '.github/workflows/compatibility.yml';
const CALLED = `halogenhq/plugins/${WORKFLOW}@`;

export interface Build {
    edition: Edition;
    package: string;
    plugin: string;
    renderers: string;
    version: string;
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
        const report = (message: string) => problems.push({ file: `listings/${id}.toml`, message });
        if (listing.type !== 'plugin') {
            report(`a listing of type \`${listing.type}\` has no build check yet, so it can't be listed yet`);
            continue;
        }
        for (const { edition, name } of packagesOf(listing)) {
            const { release } = await releaseOf(registries, edition, name);
            if (!release) {
                // listing.yml says why, and a paid package that isn't public is listed as not checked.
                continue;
            }
            const slug = await repositoryOf(registries, edition, name, release.version);
            const workflow = slug && (await registries.repositoryFile(slug, WORKFLOW));
            const call = workflow ? callOf(workflow, edition, name) : undefined;
            if (!call) {
                report(`the repository of \`${name}\` has no ${WORKFLOW} that calls the directory's check for it`);
                continue;
            }
            const build = { edition, package: name, ...call, version: release.version };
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

export function callOf(
    workflow: string,
    edition: Edition,
    name: string,
): { plugin: string; renderers: string } | undefined {
    let jobs: unknown;
    try {
        jobs = (parse(workflow) as { jobs?: unknown } | null)?.jobs;
    } catch {
        return undefined;
    }
    for (const job of Object.values(jobs ?? {}) as ({ uses?: unknown; with?: Record<string, unknown> } | null)[]) {
        if (typeof job?.uses === 'string' && job.uses.startsWith(CALLED) && job.with?.edition === edition) {
            const { package: called, plugin, renderers } = job.with;
            if (called === name) {
                return { plugin: String(plugin ?? ''), renderers: String(renderers ?? '') };
            }
        }
    }
    return undefined;
}

async function repositoryOf(
    registries: Registries,
    edition: Edition,
    name: string,
    version: string,
): Promise<string | undefined> {
    const url =
        edition === 'rust'
            ? (await registries.crateRelease(name, version))?.repository
            : (await registries.goOrigin(name, version))?.URL;
    return url ? githubSlug(url) : undefined;
}
