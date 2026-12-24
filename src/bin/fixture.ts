// Writes the application that checks the plugin on one Halogen release and one Laravel, for compatibility.yml.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { SKELETON, skeletonOf, targetOfRun } from '../compatibility.ts';
import { goFixture, phpFixture, rustFixture, write } from '../fixture.ts';
import { Http } from '../http.ts';
import { Registries } from '../registries.ts';
import { fail, variable } from '../report.ts';
import { findSource } from '../source.ts';

try {
    const target = targetOfRun();
    const halogen = variable('HALOGEN');
    const laravel = variable('LARAVEL');
    const root = variable('FIXTURE_ROOT');
    const checkout = variable('PLUGIN_ROOT');
    const directory = target.version
        ? undefined
        : relative(root, join(checkout, findSource(checkout, target.language, target.name).directory));
    if (target.language === 'php') {
        const skeleton = `${SKELETON}:${await skeletonOf(new Registries(new Http()), laravel)}`;
        const flags = ['--no-install', '--no-scripts', '--no-interaction', '--no-progress'];
        execFileSync('composer', ['create-project', ...flags, skeleton, root], { stdio: 'inherit' });
        const manifest = JSON.parse(readFileSync(join(root, 'composer.json'), 'utf8')) as Parameters<
            typeof phpFixture
        >[4];
        write(root, phpFixture(target, halogen, laravel, directory, manifest));
    } else {
        write(root, { rust: rustFixture, go: goFixture }[target.language](target, halogen, laravel, directory));
    }
} catch (error) {
    fail(error);
}
