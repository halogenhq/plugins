// Writes the application that checks the plugin on one Halogen release and one Laravel, for compatibility.yml.
import { join, relative } from 'node:path';

import { targetOfRun } from '../compatibility.ts';
import { goFixture, rustFixture, write } from '../fixture.ts';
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
        : relative(root, join(checkout, findSource(checkout, target.edition, target.name).directory));
    write(
        root,
        target.edition === 'go'
            ? goFixture(target, halogen, laravel, directory)
            : rustFixture(target, halogen, laravel, directory),
    );
} catch (error) {
    fail(error);
}
