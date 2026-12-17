// Plans the night's checks of the listings, against checks.json in CHECKS when there is one, for checks.yml.
import { existsSync, readFileSync } from 'node:fs';

import * as core from '@actions/core';

import { planChecks } from '../checks.ts';
import { readDirectory } from '../directory.ts';
import { filesOfDisk } from '../files.ts';
import { Http } from '../http.ts';
import type { Checks } from '../publish.ts';
import { Registries } from '../registries.ts';
import { fail, output, variable } from '../report.ts';

try {
    const path = variable('CHECKS');
    const checks = (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}) as Checks;
    const { listings } = readDirectory(filesOfDisk(process.cwd()));
    const registries = new Registries(new Http({ token: process.env.GITHUB_TOKEN }));
    const { planned, notices } = await planChecks(listings.values(), checks, registries, new Date());
    for (const notice of notices) {
        core.notice(notice);
    }
    console.log(`${planned.length} combinations are due.`);
    output('checks', planned);
} catch (error) {
    fail(error);
}
