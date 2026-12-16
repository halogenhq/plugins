// Writes the application that checks the plugin on one Halogen release, for compatibility.yml.
import { join, relative } from 'node:path';

import { targetOfRun } from '../compatibility.ts';
import { goFixture, rustFixture, write } from '../fixture.ts';
import { Http } from '../http.ts';
import { HALOGEN } from '../packages.ts';
import { Registries } from '../registries.ts';
import { fail, variable } from '../report.ts';
import { findSource } from '../source.ts';

try {
    const target = targetOfRun();
    const halogen = variable('HALOGEN');
    const root = variable('FIXTURE_ROOT');
    const checkout = variable('PLUGIN_ROOT');
    const directory = target.version
        ? undefined
        : relative(root, join(checkout, findSource(checkout, target.edition, target.name).directory));
    write(
        root,
        target.edition === 'go'
            ? goFixture(target, halogen, directory)
            : rustFixture(target, halogen, await laravelOf(halogen), directory),
    );
} catch (error) {
    fail(error);
}

async function laravelOf(halogen: string): Promise<string> {
    const versions = await new Registries(new Http()).crateVersions(HALOGEN.rust);
    const requirement = versions?.find(({ version }) => version === halogen)?.requires['laravel-rust'];
    if (!requirement) {
        throw new Error(`crates.io has no Halogen ${halogen}`);
    }
    return requirement;
}
