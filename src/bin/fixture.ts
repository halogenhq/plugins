// Writes the application that checks the plugin on one Halogen release and one Laravel, for compatibility.yml.
import { join, relative } from 'node:path';

import { targetOfRun } from '../compatibility.ts';
import { goFixture, rustFixture, write } from '../fixture.ts';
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
        : relative(root, join(checkout, findSource(checkout, target.edition, target.name).directory));
    const aliases = target.mode === 'icon-set' ? await iconAliases(target.edition, halogen) : [];
    write(
        root,
        target.edition === 'go'
            ? goFixture(target, halogen, laravel, directory, aliases)
            : rustFixture(target, halogen, laravel, directory, aliases),
    );
} catch (error) {
    fail(error);
}

// The places where the release's panel shows an icon of its own, from its contract at its commit.
async function iconAliases(edition: 'rust' | 'go', halogen: string): Promise<string[]> {
    const pseudo = /-(?:\d+\.)?\d{14}-([0-9a-f]{12})$/.exec(halogen)?.[1];
    const ref = pseudo ?? `v${halogen.replace(/^v/, '')}`;
    const schema = await new Registries(new Http({ token: process.env.GITHUB_TOKEN })).repositoryFile(
        'halogenhq/halogen',
        'contract/v1/icons.schema.json',
        ref,
    );
    const aliases =
        schema && (JSON.parse(schema) as { $defs?: { IconAlias?: { enum?: string[] } } }).$defs?.IconAlias?.enum;
    if (!aliases) {
        throw new Error(`Halogen ${halogen} (${edition}) has no icon aliases in its contract`);
    }
    return aliases;
}
