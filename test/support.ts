import { readFileSync } from 'node:fs';

import { Http } from '../src/http.ts';
import { Registries } from '../src/registries.ts';
import type { Listing } from '../src/toml.ts';

export interface Answer {
    status: number;
    body: string;
}

// The registries' real answers on 2026-12-16.
export const recorded = JSON.parse(
    readFileSync(new URL('./fixtures/registries.json', import.meta.url), 'utf8'),
) as Record<string, Answer>;

// CONTRIBUTING.md's examples are the tests' data, so they stay valid.
export const [exampleListing = '', exampleAdvisory = ''] = [
    ...readFileSync(new URL('../CONTRIBUTING.md', import.meta.url), 'utf8').matchAll(/```toml\n([^]*?)```/g),
].map(([, block]) => block ?? '');

export function ok(body: unknown): Answer {
    return { status: 200, body: typeof body === 'string' ? body : JSON.stringify(body) };
}

export const missing: Answer = { status: 404, body: '' };

export function registriesOf(answers: Record<string, Answer> = {}): Registries {
    const fetch = (input: string | URL | Request): Promise<Response> => {
        const answer = answers[String(input)] ?? recorded[String(input)];
        if (!answer) {
            throw new Error(`no recorded answer for ${String(input)}`);
        }
        return Promise.resolve(new Response(answer.body, { status: answer.status }));
    };
    return new Registries(new Http({ fetch, sleep: () => Promise.resolve() }));
}

export function listingOf(changes: Partial<Listing> = {}): Listing {
    return {
        id: 'link-checker',
        name: 'Link Checker',
        kind: 'plugin',
        categories: ['operations'],
        description: 'Finds broken links in your records.',
        repository: 'https://github.com/acme/halogen-link-checker',
        docs: 'https://acme.example.com/link-checker',
        authors: ['ada'],
        pricing: { type: 'free' },
        editions: { rust: { crate: 'halogen-link-checker' }, go: { module: GO } },
        disclosures: { network: true, external_services: [], telemetry: false },
        ...changes,
    };
}

export const GO = 'github.com/acme/halogen-link-checker/go';

// Invented answers in the recordings' shapes: no plugin is published yet.
export function published(): Record<string, Answer> {
    const repository = { full_name: 'acme/halogen-link-checker', private: false, archived: false };
    return {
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
