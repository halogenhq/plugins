import semver from 'semver';

import { readAdvisories, type Advisory, type Range } from './toml.ts';

const EDITIONS = ['rust', 'go'] as const;

export function advisoryProblems(file: Uint8Array): string[] {
    const { value, problems } = readAdvisories(file);
    if (!value) {
        return problems;
    }
    const entries = value.advisory ?? [];
    return [...entries.flatMap((entry) => rangeProblems(entry)), ...idProblems(entries)];
}

export function affects(advisory: Advisory, version: string): boolean {
    return advisory.affected.some(
        ({ introduced, fixed }) =>
            (!introduced || semver.gte(version, introduced)) && (!fixed || semver.lt(version, fixed)),
    );
}

// The editions' patch releases differ, so one advisory may take an entry for each.
function idProblems(entries: Advisory[]): string[] {
    const problems: string[] = [];
    for (const [id, shared] of Map.groupBy(entries, (entry) => entry.id)) {
        for (const edition of EDITIONS) {
            if (shared.filter((entry) => (entry.editions ?? EDITIONS).includes(edition)).length > 1) {
                problems.push(`${id} has more than one entry for the ${edition} edition`);
            }
        }
        if (new Set(shared.map((entry) => entry.plugin)).size > 1) {
            problems.push(`${id} names more than one plugin`);
        }
    }
    return problems;
}

// The doctors name the fix of the first range that holds a version, so the ranges can't overlap.
function rangeProblems({ id, affected }: Advisory): string[] {
    const problems: string[] = [];
    let previous: Range | undefined;
    for (const range of affected) {
        if (range.introduced && range.fixed && semver.gte(range.introduced, range.fixed)) {
            problems.push(`${id} is fixed in ${range.fixed}, which isn't after ${range.introduced}`);
        }
        if (previous && !(previous.fixed && range.introduced && semver.gte(range.introduced, previous.fixed))) {
            problems.push(`${id}'s ranges overlap or aren't in order`);
        }
        previous = range;
    }
    return problems;
}
