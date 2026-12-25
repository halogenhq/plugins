// Writes the issue that lists the packages without a listing to the file that it's given, for unlisted.yml.
import { writeFileSync } from 'node:fs';

import { readDirectory } from '../directory.ts';
import { filesOfDisk } from '../files.ts';
import { Http } from '../http.ts';
import { Registries } from '../registries.ts';
import { fail, variable } from '../report.ts';
import { issueOf, unlistedPackages } from '../unlisted.ts';

try {
    const { listings } = readDirectory(filesOfDisk(process.cwd()));
    const unlisted = await unlistedPackages(new Registries(new Http()), listings);
    writeFileSync(variable('OUTPUT'), issueOf(unlisted));
    console.log(
        `${unlisted.crates.length} crates, ${unlisted.modules.length} Go modules and ${unlisted.packages.length} Composer packages have no listing.`,
    );
} catch (error) {
    fail(error);
}
