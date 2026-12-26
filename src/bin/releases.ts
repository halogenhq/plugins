// Lists the Halogen releases and the Laravel of each that the check runs on, for compatibility.yml.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import semver from 'semver';
import { parse } from 'smol-toml';

import { checkMatrix, LARAVEL, targetOfRun, type Target } from '../compatibility.ts';
import { Http } from '../http.ts';
import { goRequirement, HALOGEN } from '../packages.ts';
import { Registries } from '../registries.ts';
import { fail, output, variable } from '../report.ts';
import { findSource } from '../source.ts';

const registries = new Registries(new Http());

try {
    const target = targetOfRun();
    const only = {
        halogen: process.env.HALOGEN_RELEASE || undefined,
        laravel: process.env.LARAVEL_RELEASE || undefined,
    };
    const matrix =
        target.mode === 'kit'
            ? [starterVersions(target, variable('PLUGIN_ROOT'))]
            : await checkMatrix(registries, target.language, await requirementOf(target), target.renderers, only);
    console.log(
        `${target.name} is checked on ${matrix.map(({ halogen, laravel }) => `Halogen ${halogen} and Laravel ${laravel}`).join(', ')}.`,
    );
    output('matrix', matrix);
} catch (error) {
    fail(error);
}

async function requirementOf(target: Target): Promise<string> {
    if (!target.version) {
        return findSource(variable('PLUGIN_ROOT'), target.language, target.name).halogen;
    }
    const { language, name, version } = target;
    const requirement = await {
        rust: async () =>
            (await registries.crateVersions(name))?.find((found) => found.version === version)?.requires.halogen,
        go: async () => goRequirement((await registries.goMod(name, version)) ?? '', HALOGEN.go),
        php: async () =>
            (await registries.packageVersions(name))?.find((found) => found.version === semver.valid(version))
                ?.requires[HALOGEN.php],
    }[language]();
    if (!requirement) {
        throw new Error(`${name} ${version} isn't published, or doesn't depend on ${HALOGEN[language]}`);
    }
    return requirement;
}

// A kit runs on the Halogen and the Laravel that its application locks.
function starterVersions(target: Target, root: string): { halogen: string; laravel: string } {
    if (target.language === 'rust') {
        const { package: locked = [] } = parse(readFileSync(join(root, 'Cargo.lock'), 'utf8')) as {
            package?: { name: string; version: string }[];
        };
        const version = (name: string) => locked.find((found) => found.name === name)?.version;
        const [halogen, laravel] = [version(HALOGEN.rust), version(LARAVEL.rust)];
        if (!halogen || !laravel) {
            throw new Error(`${target.name}'s Cargo.lock has no ${HALOGEN.rust} or no ${LARAVEL.rust}`);
        }
        return { halogen, laravel };
    }
    if (target.language === 'php') {
        const { packages } = JSON.parse(readFileSync(join(root, 'composer.lock'), 'utf8')) as {
            packages: { name: string; version: string }[];
        };
        const version = (name: string) => packages.find((found) => found.name === name)?.version;
        const [halogen, laravel] = [version(HALOGEN.php), version(LARAVEL.php)];
        if (!halogen || !laravel) {
            throw new Error(`${target.name}'s composer.lock has no ${HALOGEN.php} or no ${LARAVEL.php}`);
        }
        return { halogen: semver.valid(halogen) ?? halogen, laravel: semver.valid(laravel) ?? laravel };
    }
    const goMod = readFileSync(join(root, 'go.mod'), 'utf8');
    const [halogen, laravel] = [goRequirement(goMod, HALOGEN.go), goRequirement(goMod, LARAVEL.go)];
    if (!halogen || !laravel) {
        throw new Error(`${target.name}'s go.mod doesn't require ${HALOGEN.go} and ${LARAVEL.go}`);
    }
    return { halogen, laravel };
}
