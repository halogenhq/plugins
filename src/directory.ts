import { advisoryProblems } from './advisories.ts';
import { ADVISORIES, type Files } from './files.ts';
import { imageProblems } from './image.ts';
import { nameProblems, packagesOf } from './names.ts';
import { readListing, type Listing } from './toml.ts';

export interface Problem {
    // Empty for a problem of no file.
    file: string;
    message: string;
}

export interface Directory {
    listings: Map<string, Listing>;
    problems: Problem[];
}

const MAX_BYTES = { listing: 10_000, advisories: 1_000_000, image: 2_000_000 };
const LISTING = /^listings\/([a-z0-9-]+)\.(toml|png|webp)$/;

export function listingId(path: string): string | undefined {
    return LISTING.exec(path)?.[1];
}

export function readDirectory(files: Files): Directory {
    const listings = new Map<string, Listing>();
    const problems: Problem[] = [];
    const report = (file: string, messages: string[]) =>
        problems.push(...messages.map((message) => ({ file, message })));

    for (const { path, plain, size, read } of files.values()) {
        const [, id, extension] = LISTING.exec(path) ?? [];
        if (!plain) {
            report(path, ["it isn't a plain file"]);
        } else if (size > limitOf(path)) {
            report(path, [`it has ${size} bytes, over the limit of ${limitOf(path)}`]);
        } else if (path === ADVISORIES) {
            report(path, advisoryProblems(read()));
        } else if (!id || !extension) {
            report(path, ['listings/ holds `<id>.toml` and its image, `<id>.png` or `<id>.webp`']);
        } else if (extension !== 'toml') {
            report(path, files.has(`listings/${id}.toml`) ? imageProblems(path, read()) : ['it has no listing']);
        } else {
            const { value, problems: unread } = readListing(read());
            report(path, unread);
            if (value) {
                report(path, value.id === id ? nameProblems(value) : [`its ID is \`${value.id}\``]);
                report(path, imageCount(files, id));
                listings.set(id, value);
            }
        }
    }

    const owners = new Map<string, string>();
    for (const [id, listing] of listings) {
        const path = `listings/${id}.toml`;
        for (const { name } of packagesOf(listing)) {
            const other = owners.get(name);
            report(path, other ? [`\`${name}\` is already listed as \`${other}\``] : []);
            owners.set(name, id);
        }
        if (listing.successor && (listing.successor === id || !listings.has(listing.successor))) {
            report(path, [`its successor \`${listing.successor}\` isn't another listing`]);
        }
    }
    return { listings, problems };
}

function limitOf(path: string): number {
    return MAX_BYTES[path === ADVISORIES ? 'advisories' : path.endsWith('.toml') ? 'listing' : 'image'];
}

function imageCount(files: Files, id: string): string[] {
    const images = ['png', 'webp'].filter((extension) => files.has(`listings/${id}.${extension}`));
    return images.length === 1 ? [] : ['it needs one image beside it, `<id>.png` or `<id>.webp`'];
}
