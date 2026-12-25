import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { parse } from 'smol-toml';

import { goRequirement, HALOGEN } from './packages.ts';
import type { Language } from './names.ts';

export interface Source {
    directory: string;
    halogen: string;
}

const MANIFEST: Record<Language, string> = {
    rust: 'Cargo.toml',
    go: 'go.mod',
    php: 'composer.json',
};

export function findSource(root: string, language: Language, name: string): Source {
    const manifest = MANIFEST[language];
    const manifests = execFileSync('git', ['ls-files', '-z', '--', manifest, `**/${manifest}`], {
        cwd: root,
        encoding: 'utf8',
    })
        .split('\0')
        .filter((path) => path !== '');
    const found = manifests.find((path) => declares(language, readFileSync(join(root, path), 'utf8'), name));
    if (!found) {
        throw new Error(`the repository has no ${manifest} of \`${name}\``);
    }
    const text = readFileSync(join(root, found), 'utf8');
    const halogen = {
        rust: () => cargoRequirement(join(root, found), name),
        go: () => goRequirement(text, HALOGEN.go),
        php: () => (JSON.parse(text) as { require?: Record<string, string> }).require?.[HALOGEN.php],
    }[language]();
    if (!halogen) {
        throw new Error(`${found} doesn't depend on \`${HALOGEN[language]}\``);
    }
    return { directory: dirname(found), halogen };
}

function declares(language: Language, manifest: string, name: string): boolean {
    if (language === 'go') {
        return /^module\s+"?([^\s"]+)/m.exec(manifest)?.[1] === name;
    }
    if (language === 'php') {
        return (JSON.parse(manifest) as { name?: string }).name === name;
    }
    const { package: declared } = parse(manifest) as { package?: { name?: string } };
    return declared?.name === name;
}

// Cargo reads what a manifest inherits from its workspace.
function cargoRequirement(manifest: string, name: string): string | undefined {
    const metadata = JSON.parse(
        execFileSync('cargo', ['metadata', '--no-deps', '--format-version', '1', '--manifest-path', manifest], {
            encoding: 'utf8',
            maxBuffer: 50_000_000,
        }),
    ) as { packages: { name: string; dependencies: { name: string; kind: string | null; req: string }[] }[] };
    return metadata.packages
        .find((found) => found.name === name)
        ?.dependencies.find((dependency) => dependency.name === HALOGEN.rust && dependency.kind === null)?.req;
}
