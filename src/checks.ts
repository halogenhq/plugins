// The directory's own checks of its listings: what checks.yml runs each night, and how each run joins checks.json.
import { callOf, repositoryOf } from './builds.ts';
import { checkMatrix, renderersOn, targetOf, type Mode, type Target } from './compatibility.ts';
import { LANGUAGES, packagesOf, startersOf, type Language } from './names.ts';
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
    language: Language;
    package: string;
    plugin: string;
    renderers: string;
    version: string;
    mode: Mode;
    halogen: string;
    laravel: string;
    // `<id>.<language>`, the name that its result is uploaded under.
    record: string;
}

export interface Result {
    id: string;
    language: Language;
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
        for (const { language, name } of packagesOf(listing)) {
            const { release } = await releaseOf(registries, language, name);
            if (!release) {
                continue;
            }
            const slug = await repositoryOf(registries, language, name, release.version);
            const workflow = slug && (await registries.repositoryFile(slug, '.github/workflows/compatibility.yml'));
            const call = workflow ? callOf(workflow, name, mode) : undefined;
            if (!call) {
                notices.push(
                    `${listing.id}: the repository of \`${name}\` has no workflow that calls the check for it`,
                );
                continue;
            }
            let matrix: { halogen: string; laravel: string }[];
            try {
                const { renderers } = targetOf({ language, package: name, ...call, version: release.version });
                matrix = await checkMatrix(registries, language, release.halogen, renderers);
            } catch (error) {
                notices.push(`${listing.id}: ${error instanceof Error ? error.message : String(error)}`);
                continue;
            }
            for (const { halogen, laravel } of matrix) {
                const last = lastRun(checks, listing.id, language, { version: release.version, halogen, laravel });
                if (last === undefined || now.getTime() - last >= FRESH) {
                    const planned = {
                        language,
                        package: name,
                        ...call,
                        version: release.version,
                        halogen,
                        laravel,
                    };
                    due.push({ planned: { ...planned, record: `${listing.id}.${language}` }, last: last ?? 0 });
                }
            }
        }
        for (const { language, repository } of startersOf(listing)) {
            const slug = githubSlug(repository);
            const head = slug && (await registries.headCommit(slug));
            if (!slug || !head) {
                continue;
            }
            // A kit runs on what its application locks, which the run reads, so its commit names the combination.
            const last = lastRun(checks, listing.id, language, { version: head });
            if (last === undefined || now.getTime() - last >= FRESH) {
                const planned: Planned = {
                    language,
                    package: slug,
                    plugin: '',
                    renderers: '',
                    version: '',
                    mode,
                    halogen: '',
                    laravel: '',
                    record: `${listing.id}.${language}`,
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

function lastRun(checks: Checks, id: string, language: Language, of: Partial<Check>): number | undefined {
    const runs = (checks[id]?.[language] ?? []).filter((run) =>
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
    const [, id = '', named] = /^([a-z0-9-]+)\.([a-z]+)$/.exec(record) ?? [];
    const language = LANGUAGES.find((known) => known === named);
    if (!language) {
        throw new Error(`\`record\` is \`<id>.<language>\`, not ${JSON.stringify(record)}`);
    }
    return {
        id,
        language,
        check: {
            version: target.version ?? run.commit ?? '',
            halogen: run.halogen,
            laravel: run.laravel,
            renderers: renderersOn(target.renderers, run.halogen),
            results: run.results,
            run: run.run,
            checked_at: run.at.toISOString().replace(/\.\d+Z$/, 'Z'),
        },
    };
}

// The results join the runs before them: one of the same combination replaces its last run, and a release's runs go
// once a newer one in its language is checked.
export function recordChecks(checks: Checks, results: Result[]): Checks {
    const merged: Checks = structuredClone(checks);
    for (const { id, language, check } of results) {
        const runs = (merged[id] ??= {})[language] ?? [];
        const kept = runs.filter(
            (run) => run.version === check.version && !(run.halogen === check.halogen && run.laravel === check.laravel),
        );
        merged[id][language] = [...kept, check];
    }
    return merged;
}
