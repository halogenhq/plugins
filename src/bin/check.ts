// Checks the directory's data on the disk, with no request: `npm run check`.
import { readFileSync } from 'node:fs';

import { readDirectory } from '../directory.ts';
import { BUILT_IN, filesOfDisk } from '../files.ts';
import { report } from '../report.ts';
import { readBuiltIns } from '../toml.ts';

const root = process.cwd();
const { listings, problems } = readDirectory(filesOfDisk(root));
const builtIns = readBuiltIns(readFileSync(`${root}/${BUILT_IN}`));
problems.push(...builtIns.problems.map((message) => ({ file: BUILT_IN, message })));
report(problems);
if (problems.length === 0) {
    console.log(
        `${listings.size} listings, ${builtIns.value?.feature.length} built-in features and the advisories are valid.`,
    );
}
