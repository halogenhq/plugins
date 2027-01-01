import { advisoryProblems } from './advisories.ts';
import { ADVISORIES, AUTHORS, LISTINGS, type File, type Files } from './files.ts';
import { imageProblems, sizeOf, type Media } from './image.ts';
import { nameProblems, packagesOf, startersOf } from './names.ts';
import { readAuthor, readListing, type Author, type Listing } from './toml.ts';

export interface Problem {
    // Empty for a problem of no file.
    file: string;
    message: string;
}

export interface Directory {
    listings: Map<string, Listing>;
    authors: Map<string, Author>;
    problems: Problem[];
}

const MAX_BYTES = { toml: 10_000, advisories: 1_000_000 };
const ENTRY = /^(listings|authors)\/([^/]+)\/(.+)$/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LOGIN = /^[a-z0-9](-?[a-z0-9]){0,38}$/;
// What a theme's page shows, the same three screens for every theme.
const THEME_SCREENS = ['dashboard', 'list', 'form'];

type Report = (file: string, messages: string[]) => void;

// The folder that a file of the data belongs to, such as `listings/link-checker`.
export function folderOf(path: string): string | undefined {
    return /^(listings|authors)\/[^/]+/.exec(path)?.[0];
}

export function readDirectory(files: Files): Directory {
    const listings = new Map<string, Listing>();
    const authors = new Map<string, Author>();
    const problems: Problem[] = [];
    const report: Report = (file, messages) => problems.push(...messages.map((message) => ({ file, message })));

    const folders = new Map<string, Map<string, File>>();
    for (const file of files.values()) {
        const [, root, name, rest] = ENTRY.exec(file.path) ?? [];
        if (!file.plain) {
            report(file.path, ["it isn't a plain file"]);
        } else if (file.path === ADVISORIES) {
            report(file.path, tooLarge(file, MAX_BYTES.advisories) ?? advisoryProblems(file.read()));
        } else if (!root || !name || !rest) {
            report(file.path, [`${LISTINGS}/ holds a folder for each listing, and ${AUTHORS}/ one for each author`]);
        } else {
            const folder = `${root}/${name}`;
            folders.set(folder, (folders.get(folder) ?? new Map()).set(rest, file));
        }
    }

    for (const [folder, inside] of folders) {
        const [root = '', name = ''] = folder.split('/');
        if (root === LISTINGS) {
            const listing = readListingFolder(folder, name, inside, report);
            if (listing) {
                listings.set(name, listing);
            }
        } else {
            const author = readAuthorFolder(folder, name, inside, report);
            if (author) {
                authors.set(name, author);
            }
        }
    }

    const owners = new Map<string, string>();
    for (const [id, listing] of listings) {
        const path = `${LISTINGS}/${id}/listing.toml`;
        const sources = [
            ...packagesOf(listing).map(({ name }) => name),
            ...startersOf(listing).map(({ repository }) => repository.toLowerCase()),
        ];
        for (const name of sources) {
            const other = owners.get(name);
            report(path, other ? [`\`${name}\` is already listed as \`${other}\``] : []);
            owners.set(name, id);
        }
        if (listing.successor && (listing.successor === id || !listings.has(listing.successor))) {
            report(path, [`its successor \`${listing.successor}\` isn't another listing`]);
        }
        for (const login of listing.authors) {
            if (!folders.get(`${AUTHORS}/${login}`)?.has('author.toml')) {
                report(path, [`its author \`${login}\` has no ${AUTHORS}/${login}/author.toml`]);
            }
        }
    }
    return { listings, authors, problems };
}

function readListingFolder(folder: string, id: string, inside: Map<string, File>, report: Report) {
    const path = `${folder}/listing.toml`;
    const file = inside.get('listing.toml');
    if (!ID.test(id)) {
        report(folder, ["a listing's folder is named by its ID, such as `link-checker`"]);
        return undefined;
    }
    if (!file) {
        report(path, ["it's missing"]);
        return undefined;
    }
    const { value: listing, problems } = read(file, readListing);
    report(path, problems);
    if (!listing) {
        return undefined;
    }
    const own =
        listing.id === id ? [...nameProblems(listing), ...listingProblems(listing)] : [`its ID is \`${listing.id}\``];
    report(path, own);
    const expected = 'listing.toml, the screenshots that it names, and the cover if it has `[cover]`';
    const media = mediaOf(listing, (path) => inside.has(path));
    checkFiles(folder, inside, 'listing.toml', media, expected, report);
    return listing;
}

function readAuthorFolder(folder: string, login: string, inside: Map<string, File>, report: Report) {
    const path = `${folder}/author.toml`;
    const file = inside.get('author.toml');
    if (!LOGIN.test(login)) {
        report(folder, ["an author's folder is named by their GitHub login, in lowercase"]);
        return undefined;
    }
    if (!file) {
        report(path, ["it's missing"]);
        return undefined;
    }
    const { value: author, problems } = read(file, readAuthor);
    report(path, problems);
    if (!author) {
        return undefined;
    }
    report(path, author.login === login ? [] : [`its login is \`${author.login}\``]);
    // The avatar is optional: without it, the directory shows the one of GitHub.
    const avatar = new Map<string, Media>(inside.has('avatar.webp') ? [['avatar.webp', 'avatar']] : []);
    checkFiles(folder, inside, 'author.toml', avatar, 'author.toml and avatar.webp', report);
    return author;
}

// Each image that the folder should hold is there and meets its spec, and the folder holds nothing else.
function checkFiles(
    folder: string,
    inside: Map<string, File>,
    toml: string,
    media: Map<string, Media>,
    expected: string,
    report: Report,
): void {
    const sizes = new Map<string, string>();
    for (const [name, kind] of media) {
        const file = inside.get(name);
        const problems = file ? imageProblems(kind, file.size, file.read) : ["it's missing"];
        const size = file && problems.length === 0 ? sizeOf(file.read()) : undefined;
        if (size) {
            sizes.set(name, `${size.width}×${size.height}`);
            // The website draws both variants in one frame.
            const light = sizes.get(name.replace('-dark.', '-light.'));
            if (light && light !== sizes.get(name)) {
                problems.push(`it is ${sizes.get(name)}, and its light variant is ${light}: give both one size`);
            }
        }
        report(`${folder}/${name}`, problems);
    }
    for (const name of inside.keys()) {
        if (name !== toml && !media.has(name)) {
            report(`${folder}/${name}`, [`it isn't one of the folder's files, which are ${expected}`]);
        }
    }
}

// Every image of a listing, by its path in the listing's folder. A dark variant counts if it's there, and always for a
// theme's screenshot, since its page shows both modes.
export function mediaOf(listing: Listing, has: (path: string) => boolean): Map<string, Media> {
    const media = new Map<string, Media>();
    const add = (name: string, kind: Media, dark: boolean) => {
        media.set(`${name}-light.webp`, kind);
        if (dark || has(`${name}-dark.webp`)) {
            media.set(`${name}-dark.webp`, kind);
        }
    };
    if (listing.cover) {
        add('cover', 'cover', false);
    }
    for (const { name, viewport } of listing.screenshots) {
        add(`screenshots/${name}`, viewport, listing.type === 'theme');
    }
    return media;
}

// What the schema can't say.
function listingProblems(listing: Listing): string[] {
    const problems: string[] = [];
    const names = listing.screenshots.map(({ name }) => name);
    for (const name of new Set(names.filter((name, index) => names.indexOf(name) !== index))) {
        problems.push(`the screenshot \`${name}\` is there twice`);
    }
    if (!listing.screenshots.some(({ viewport }) => viewport === 'desktop')) {
        problems.push('it needs a desktop screenshot');
    }
    if (listing.type === 'theme') {
        const missing = THEME_SCREENS.filter((screen) => !names.includes(screen));
        if (missing.length > 0) {
            problems.push(`a theme's screenshots are ${THEME_SCREENS.join(', ')}, and it lacks ${missing.join(', ')}`);
        }
    }
    if (listing.price.model === 'paid' && !Intl.supportedValuesOf('currency').includes(listing.price.currency)) {
        problems.push(`price.currency \`${listing.price.currency}\` isn't an ISO 4217 code`);
    }
    return problems;
}

function read<T>(file: File, reader: (bytes: Uint8Array) => { value?: T; problems: string[] }) {
    const large = tooLarge(file, MAX_BYTES.toml);
    return large ? { problems: large } : reader(file.read());
}

function tooLarge(file: File, limit: number): string[] | undefined {
    return file.size > limit ? [`it has ${file.size} bytes, over the limit of ${limit}`] : undefined;
}
