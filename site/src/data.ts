// Everything the site shows, read once as it builds. `npm run site:build` runs at the repository's root, where the
// index is, and `site.yml` puts the `facts` branch's files there.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import semver from 'semver';

import { readDirectory } from '../../src/directory.ts';
import type { Facts } from '../../src/facts.ts';
import { ADVISORIES, BUILT_IN, filesOfDisk } from '../../src/files.ts';
import { Http } from '../../src/http.ts';
import { HALOGEN } from '../../src/packages.ts';
import { Registries } from '../../src/registries.ts';
import { listingView, type Checks, type HalogenReleases, type ListingView } from '../../src/site.ts';
import { readAdvisories, readBuiltIns, type Advisory, type BuiltIn } from '../../src/toml.ts';

const root = process.cwd();

function optionalJson<T>(file: string): T | undefined {
    const path = join(root, file);
    return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : undefined;
}

function valueOf<T>(read: { value?: T; problems: string[] }, file: string): T {
    if (!read.value) {
        throw new Error(`${file}: ${read.problems.join('; ')}`);
    }
    return read.value;
}

async function halogenReleases(): Promise<HalogenReleases> {
    const registries = new Registries(new Http({ token: process.env.GITHUB_TOKEN }));
    const crates = (await registries.crateVersions(HALOGEN.rust)) ?? [];
    const modules = await registries.goVersions(HALOGEN.go);
    const released = <T>(versions: T[], read: (version: T) => [string, string | undefined, boolean]) =>
        versions.flatMap((version) => {
            const [name, published, withdrawn] = read(version);
            const valid = semver.valid(name);
            return valid && !withdrawn && !semver.prerelease(valid) ? [{ version: valid, published }] : [];
        });
    return {
        rust: released(crates, ({ version, published, yanked }) => [version, published, yanked]),
        go: released(modules, ({ version, commitTime, retracted }) => [version, commitTime, retracted]),
    };
}

const { listings, problems } = readDirectory(filesOfDisk(root));
if (problems.length > 0) {
    throw new Error(problems.map(({ file, message }) => `${file}: ${message}`).join('\n'));
}

export const advisories: Advisory[] =
    valueOf(readAdvisories(readFileSync(join(root, ADVISORIES))), ADVISORIES).advisory ?? [];
export const builtIns: BuiltIn[] = valueOf(readBuiltIns(readFileSync(join(root, BUILT_IN))), BUILT_IN).feature;
export const halogen = await halogenReleases();

const facts = optionalJson<Record<string, Facts>>('facts.json') ?? {};
const checks = optionalJson<Checks>('checks.json') ?? {};

// By health, then by name.
export const listingViews: ListingView[] = [...listings.values()]
    .map((listing) => listingView(listing, facts[listing.id], checks[listing.id], halogen, advisories))
    .sort((one, other) => other.score - one.score || one.listing.name.localeCompare(other.listing.name));

export const hasFacts = Object.keys(facts).length > 0;
export const hasChecks = Object.keys(checks).length > 0;
