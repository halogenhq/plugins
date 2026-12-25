import { readFileSync } from 'node:fs';

import { Http } from '../src/http.ts';
import { MEDIA, type Media } from '../src/image.ts';
import { Registries } from '../src/registries.ts';
import type { Listing } from '../src/toml.ts';

export interface Answer {
    status: number;
    body: string | Uint8Array;
}

// The registries' real answers on 2026-12-16 and 17.
export const recorded = JSON.parse(
    readFileSync(new URL('./fixtures/registries.json', import.meta.url), 'utf8'),
) as Record<string, Answer>;

// CONTRIBUTING.md's examples are the tests' data, so they stay valid.
export const [exampleListing = '', exampleAuthor = '', exampleAdvisory = ''] = [
    ...readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8').matchAll(/```toml\n([^]*?)```/g),
].map(([, block]) => block ?? '');

// A WebP image of the size that the spec asks of the kind.
export function mediaFile(media: Media): Buffer {
    return webp(MEDIA[media].width, MEDIA[media].height);
}

// The example listing's folder and its author's, as a pull request adds them.
export function listingFolder(id = 'link-checker', listing = exampleListing): Record<string, string | Buffer> {
    const folder = `listings/${id}`;
    return {
        [`${folder}/listing.toml`]: listing,
        ...Object.fromEntries(
            ['light', 'dark'].flatMap((variant) => [
                [`${folder}/cover-${variant}.webp`, mediaFile('cover')],
                [`${folder}/screenshots/report-${variant}.webp`, mediaFile('desktop')],
                [`${folder}/screenshots/report-phone-${variant}.webp`, mediaFile('phone')],
            ]),
        ),
    };
}

export const authorFolder: Record<string, string | Buffer> = {
    'authors/ada/author.toml': exampleAuthor,
    'authors/ada/avatar.webp': mediaFile('avatar'),
};

export function ok(body: unknown): Answer {
    const raw = typeof body === 'string' || body instanceof Uint8Array;
    return { status: 200, body: raw ? body : JSON.stringify(body) };
}

export const missing: Answer = { status: 404, body: '' };

export function registriesOf(answers: Record<string, Answer> = {}): Registries {
    const fetch = (input: string | URL | Request): Promise<Response> => {
        const answer = answers[String(input)] ?? recorded[String(input)];
        if (!answer) {
            throw new Error(`no recorded answer for ${String(input)}`);
        }
        // A 204 has no body at all.
        const body =
            answer.status === 204 ? null : typeof answer.body === 'string' ? answer.body : new Uint8Array(answer.body);
        return Promise.resolve(new Response(body, { status: answer.status }));
    };
    return new Registries(new Http({ fetch, sleep: () => Promise.resolve() }));
}

export const noContent: Answer = { status: 204, body: '' };

export function listingOf(changes: Partial<Listing> = {}): Listing {
    return {
        id: 'link-checker',
        type: 'plugin',
        name: 'Link Checker',
        categories: ['operations'],
        description: 'Finds broken links in your records.',
        repository: 'https://github.com/acme/halogen-link-checker',
        docs: 'https://acme.example.com/link-checker',
        authors: ['ada'],
        price: { model: 'free' },
        languages: { rust: { crate: 'halogen-link-checker' }, go: { module: GO } },
        disclosures: { network: true, external_services: [], telemetry: false },
        cover: { alt: 'The broken links report' },
        screenshots: [{ name: 'report', viewport: 'desktop', alt: 'The broken links report' }],
        ...changes,
    };
}

export const PAID = {
    model: 'paid',
    amount: 29,
    currency: 'USD',
    period: 'once',
    url: 'https://acme.example.com/buy',
} as const;

export const PHP = 'acme/halogen-link-checker';

// The commit that Packagist read the invented release from.
export const PHP_COMMIT = '0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f60718293';

export const GO = 'github.com/acme/halogen-link-checker/go';

// Packagist's answer, with each version as given: what a version leaves out is as in the one before it.
export function packagist(name: string, ...versions: Record<string, unknown>[]): Record<string, Answer> {
    return {
        [`https://repo.packagist.org/p2/${name}.json`]: ok({
            minified: 'composer/2.0',
            packages: { [name]: versions },
            'security-advisories': [],
        }),
    };
}

// Invented answers in the recordings' shapes: no plugin is published yet.
export function published(): Record<string, Answer> {
    const repository = { full_name: 'acme/halogen-link-checker', private: false, archived: false };
    return {
        ...packagist(
            PHP,
            {
                name: PHP,
                version: 'v0.2.0',
                time: '2026-12-10T00:00:00+00:00',
                'published-time': '2026-12-10T00:05:00+00:00',
                license: ['MIT'],
                source: { type: 'git', url: 'https://github.com/acme/halogen-link-checker.git', reference: PHP_COMMIT },
                require: { php: '^8.4', 'halogen/halogen': '^0.6' },
            },
            { version: 'v0.1.0', time: '2026-12-08T00:00:00+00:00', 'published-time': '__unset' },
        ),
        'https://index.crates.io/ha/lo/halogen-link-checker': ok(
            [indexLine('0.1.0'), indexLine('0.2.0'), indexLine('0.3.0', { yanked: true })].join('\n'),
        ),
        'https://crates.io/api/v1/crates/halogen-link-checker/0.2.0': ok({
            version: { license: 'MIT OR Apache-2.0', repository: 'https://github.com/acme/halogen-link-checker' },
        }),
        'https://crates.io/api/v1/crates/halogen-link-checker/owners': ok({
            users: [{ kind: 'user', login: 'Ada', github_username_matches: true }],
        }),
        [`https://pkg.go.dev/v1/module/${GO}?licenses=true`]: ok({
            path: GO,
            version: 'v0.2.1',
            deprecated: false,
            retracted: false,
            licenses: [{ types: ['MIT'], filePath: 'LICENSE' }],
        }),
        [`https://pkg.go.dev/v1/versions/${GO}`]: ok({
            items: [
                { modulePath: GO, version: 'v0.2.1', commitTime: '2026-12-10T00:00:00Z', retracted: false },
                { modulePath: GO, version: 'v0.2.0', commitTime: '2026-12-09T00:00:00Z', retracted: false },
            ],
            total: 2,
        }),
        [`https://proxy.golang.org/${GO}/@v/v0.2.1.mod`]: ok(
            `module ${GO}\n\ngo 1.27\n\nrequire (\n\tgo.laravel.com v0.4.0\n\thalogenhq.dev/halogen v0.4.0\n)\n`,
        ),
        [`https://proxy.golang.org/${GO}/@v/v0.2.1.info`]: ok({
            Version: 'v0.2.1',
            Origin: { VCS: 'git', URL: 'https://github.com/acme/halogen-link-checker', Subdir: 'go' },
        }),
        'https://api.github.com/repos/acme/halogen-link-checker': ok({ ...repository, owner: { login: 'ada' } }),
        ...Object.fromEntries(
            ['.github/', '', 'docs/'].map((directory) => {
                const url = `https://api.github.com/repos/acme/halogen-link-checker/contents/${directory}CODEOWNERS`;
                return [url, missing];
            }),
        ),
        'https://acme.example.com/link-checker': ok('<!doctype html>'),
    };
}

export function indexLine(
    vers: string,
    { yanked = false, halogen = '^0.4.0' }: { yanked?: boolean; halogen?: string } = {},
): string {
    return JSON.stringify({
        name: 'halogen-link-checker',
        vers,
        yanked,
        deps: [
            { name: 'halogen', req: halogen, kind: 'normal' },
            { name: 'laravel-rust', req: '^0.4.0', kind: 'normal' },
        ],
    });
}

export function png(width: number, height: number): Buffer {
    const file = Buffer.alloc(33);
    file.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
    file.writeUInt32BE(13, 8);
    file.write('IHDR', 12, 'latin1');
    file.writeUInt32BE(width, 16);
    file.writeUInt32BE(height, 20);
    return file;
}

export function webp(width: number, height: number): Buffer {
    const file = Buffer.alloc(30);
    file.write('RIFF', 0, 'latin1');
    file.writeUInt32LE(22, 4);
    file.write('WEBPVP8X', 8, 'latin1');
    file.writeUInt32LE(10, 16);
    file.writeUIntLE(width - 1, 24, 3);
    file.writeUIntLE(height - 1, 27, 3);
    return file;
}
