// Adds each run's result in RESULTS to checks.json in CHECKS, and writes the whole to OUTPUT, for checks.yml.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { recordChecks, type Result } from '../checks.ts';
import type { Checks } from '../publish.ts';
import { fail, variable } from '../report.ts';
import { problemsOf, schemas } from '../schemas.ts';

try {
    const path = variable('CHECKS');
    const checks = (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}) as Checks;
    const folder = variable('RESULTS');
    const results = (existsSync(folder) ? readdirSync(folder, { recursive: true, encoding: 'utf8' }) : [])
        .filter((file) => file.endsWith('result.json'))
        .map((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')) as Result);
    const recorded = recordChecks(checks, results);
    const problems = problemsOf(schemas.checks, recorded);
    if (problems.length > 0) {
        throw new Error(`checks.json: ${problems.join('; ')}`);
    }
    writeFileSync(variable('OUTPUT'), `${JSON.stringify(recorded, undefined, 4)}\n`);
    console.log(`Recorded ${results.length} runs.`);
} catch (error) {
    fail(error);
}
