// Checks the directory's data on the disk, with no request: `npm run check`.
import { readDirectory } from '../directory.ts';
import { filesOfDisk } from '../files.ts';
import { report } from '../report.ts';

const { listings, problems } = readDirectory(filesOfDisk(process.cwd()));
report(problems);
if (problems.length === 0) {
    console.log(`${listings.size} listings and the advisories are valid.`);
}
