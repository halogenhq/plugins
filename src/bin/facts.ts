// Writes what the registries answer for each listing to the file that it's given, for facts.yml.
import { writeFileSync } from 'node:fs';

import { readDirectory } from '../directory.ts';
import { factsOf } from '../facts.ts';
import { filesOfDisk } from '../files.ts';
import { Http } from '../http.ts';
import { Registries } from '../registries.ts';
import { fail, variable } from '../report.ts';

try {
    const { listings } = readDirectory(filesOfDisk(process.cwd()));
    const registries = new Registries(new Http({ token: process.env.GITHUB_TOKEN }));
    const facts = await factsOf(registries, listings);
    writeFileSync(variable('OUTPUT'), `${JSON.stringify(facts, undefined, 4)}\n`);
    console.log(`Wrote the facts of ${listings.size} listings.`);
} catch (error) {
    fail(error);
}
