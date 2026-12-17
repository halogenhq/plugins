// Writes the directory's bundle into OUTPUT, from the index on the disk, the last bundle in PREVIOUS when there is one,
// the night's checks in CHECKS when checks.yml started the run, and what the registries and GitHub answer, for
// publish.yml.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import * as core from '@actions/core';

import { halogenReleases } from '../compatibility.ts';
import { readDirectory } from '../directory.ts';
import { ADVISORIES, BUILT_IN, filesOfDisk, firstAdded } from '../files.ts';
import { Http } from '../http.ts';
import { publish, type Checks } from '../publish.ts';
import { Registries } from '../registries.ts';
import { fail, report, variable } from '../report.ts';
import { problemsOf, schemas } from '../schemas.ts';
import { readAdvisories, readBuiltIns } from '../toml.ts';

try {
    const root = process.cwd();
    const files = filesOfDisk(root);
    const directory = readDirectory(files);
    const advisories = readAdvisories(readFileSync(join(root, ADVISORIES)));
    const builtIns = readBuiltIns(readFileSync(join(root, BUILT_IN)));
    report([
        ...directory.problems,
        ...advisories.problems.map((message) => ({ file: ADVISORIES, message })),
        ...builtIns.problems.map((message) => ({ file: BUILT_IN, message })),
    ]);
    if (process.exitCode) {
        throw new Error("the index has problems, so it isn't published");
    }

    const previous = treeOf(variable('PREVIOUS'));
    // The night's runs, which checks.yml recorded, or those of the last bundle.
    const night = process.env.CHECKS;
    const recorded = night && existsSync(night) ? readFileSync(night) : previous.get('checks.json');
    const checks = JSON.parse(recorded?.toString('utf8') ?? '{}') as unknown;
    const checkProblems = problemsOf(schemas.checks, checks);
    if (checkProblems.length > 0) {
        throw new Error(`checks.json: ${checkProblems.join('; ')}`);
    }

    const registries = new Registries(new Http({ token: process.env.GITHUB_TOKEN }));
    const bundle = await publish(
        {
            directory,
            files,
            advisories: advisories.value?.advisory ?? [],
            builtIns: builtIns.value?.feature ?? [],
            checks: checks as Checks,
            halogen: await halogenReleases(registries),
            listed: (id) => firstAdded(root, `listings/${id}/listing.toml`),
            previous,
            now: new Date(),
        },
        registries,
    );
    for (const warning of bundle.warnings) {
        core.warning(warning);
    }

    const output = variable('OUTPUT');
    rmSync(output, { recursive: true, force: true });
    for (const [path, body] of bundle.files) {
        mkdirSync(dirname(join(output, path)), { recursive: true });
        writeFileSync(join(output, path), body);
    }
    console.log(`Wrote ${bundle.files.size} files, ${directory.listings.size} listings among them, to ${output}.`);
} catch (error) {
    fail(error);
}

// Every file of the last bundle, by its path in it.
function treeOf(folder: string): Map<string, Buffer> {
    if (!existsSync(folder)) {
        return new Map();
    }
    return new Map(
        readdirSync(folder, { recursive: true, encoding: 'utf8' })
            .filter((path) => !path.split('/').includes('.git') && statSync(join(folder, path)).isFile())
            .map((path) => [path, readFileSync(join(folder, path))]),
    );
}
