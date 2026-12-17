// The directory's own checks of its listings: what checks.yml runs each night, and how each run joins checks.json.
import { callOf, repositoryOf } from './builds.ts';
import { checkMatrix, type Mode, type Target } from './compatibility.ts';
import { packagesOf, startersOf, type Edition } from './names.ts';
import { releaseOf } from './packages.ts';
import type { Check, Checks } from './publish.ts';
import { githubSlug, type Registries } from './registries.ts';
import type { Listing } from './toml.ts';

// A combination stays checked for a week, then runs again.
const FRESH = 7 * 24 * 60 * 60 * 1000;
// A matrix holds 256 jobs at most, so the rest wait for the next night, the oldest first.
const MATRIX = 256;

// One call of compatibility.yml, by its inputs.
export interface Planned {
    edition: Edition;
    package: string;
    plugin: string;
    renderers: string;
    version: string;
    mode: Mode;
    halogen: string;
    laravel: string;
    // `<id>.<edition>`, the name that its result is uploaded under.
    record: string;
}

export interface Result {
    id: string;
    edition: Edition;
    check: Check;
}

// Each listing's latest release, on each Halogen release that it allows and each Laravel of it, unless a run of that
// combination is younger than a week. A package or a starter that isn't public isn't checked.
export async function planChecks(
    listings: Iterable<Listing>,
    checks: Checks,
    registries: Registries,
    now: Date,
): Promise<{ planned: Planned[]; notices: string[] }> {
    const due: { planned: Planned; last: number }[] = [];
    const notices: string[] = [];
    for (const listing of listings) {
        if (listing.abandoned) {
            continue;
        }
        const mode: Mode = listing.type;
        for (const { edition, name } of packagesOf(listing)) {
            const { release } = await releaseOf(registries, edition, name);
            if (!release) {
                continue;
            }
            const slug = await repositoryOf(registries, edition, name, release.version);
            const workflow = slug && (await registries.repositoryFile(slug, '.github/workflows/compatibility.yml'));
            const call = workflow ? callOf(workflow, edition, name) : undefined;
            if (!call) {
                notices.push(
                    `${listing.id}: the repository of \`${name}\` has no workflow that calls the check for it`,
                );
                continue;
            }
            let matrix: { halogen: string; laravel: string }[];
            try {
                matrix = await checkMatrix(registries, edition, release.halogen);
            } catch (error) {
                notices.push(`${listing.id}: ${error instanceof Error ? error.message : String(error)}`);
                continue;
            }
            for (const { halogen, laravel } of matrix) {
                const last = lastRun(checks, listing.id, edition, { version: release.version, halogen, laravel });
                if (last === undefined || now.getTime() - last >= FRESH) {
                    const planned = {
                        edition,
                        package: name,
                        ...call,
                        version: release.version,
                        mode,
                        halogen,
                        laravel,
                    };
                    due.push({ planned: { ...planned, record: `${listing.id}.${edition}` }, last: last ?? 0 });
                }
            }
        }
        for (const { edition, repository } of startersOf(listing)) {
            const slug = githubSlug(repository);
            const head = slug && (await registries.headCommit(slug));
            if (!slug || !head) {
                continue;
            }
            // A kit runs on what its application locks, which the run reads, so its commit names the combination.
            const last = lastRun(checks, listing.id, edition, { version: head });
            if (last === undefined || now.getTime() - last >= FRESH) {
                const planned: Planned = {
                    edition,
                    package: slug,
                    plugin: '',
                    renderers: '',
                    version: '',
                    mode,
                    halogen: '',
                    laravel: '',
                    record: `${listing.id}.${edition}`,
                };
                due.push({ planned, last: last ?? 0 });
            }
        }
    }
    const planned = due.sort((one, other) => one.last - other.last).map(({ planned }) => planned);
    if (planned.length > MATRIX) {
        notices.push(`${planned.length - MATRIX} combinations wait for the next night`);
    }
    return { planned: planned.slice(0, MATRIX), notices };
}

function lastRun(checks: Checks, id: string, edition: Edition, of: Partial<Check>): number | undefined {
    const runs = (checks[id]?.[edition] ?? []).filter((run) =>
        (['version', 'halogen', 'laravel'] as const).every((key) => of[key] === undefined || run[key] === of[key]),
    );
    const times = runs.map((run) => Date.parse(run.checked_at));
    return times.length > 0 ? Math.max(...times) : undefined;
}

// A run's result, as the check's job writes it. A kit's version is the commit that it checked.
export function resultOf(
    record: string,
    target: Target,
    run: {
        halogen: string;
        laravel: string;
        results: Record<string, 'passed' | 'failed'>;
        run: string;
        at: Date;
        commit?: string;
    },
): Result {
    const [, id = '', edition] = /^([a-z0-9-]+)\.(rust|go)$/.exec(record) ?? [];
    if (edition !== 'rust' && edition !== 'go') {
        throw new Error(`\`record\` is \`<id>.<edition>\`, not ${JSON.stringify(record)}`);
    }
    return {
        id,
        edition,
        check: {
            version: target.version ?? run.commit ?? '',
            halogen: run.halogen,
            laravel: run.laravel,
            renderers: target.renderers,
            results: run.results,
            run: run.run,
            checked_at: run.at.toISOString().replace(/\.\d+Z$/, 'Z'),
        },
    };
}

// The results join the runs before them: one of the same combination replaces its last run, and a release's runs go
// once a newer one of its edition is checked.
export function recordChecks(checks: Checks, results: Result[]): Checks {
    const merged: Checks = structuredClone(checks);
    for (const { id, edition, check } of results) {
        const runs = (merged[id] ??= {})[edition] ?? [];
        const kept = runs.filter(
            (run) => run.version === check.version && !(run.halogen === check.halogen && run.laravel === check.laravel),
        );
        merged[id][edition] = [...kept, check];
    }
    return merged;
}
