// Lists the Halogen releases that the plugin allows, for compatibility.yml.
import { allowedReleases, targetOfRun, type Target } from '../compatibility.ts';
import { Http } from '../http.ts';
import { goRequirement, HALOGEN } from '../packages.ts';
import { Registries } from '../registries.ts';
import { fail, output, variable } from '../report.ts';
import { findSource } from '../source.ts';

const registries = new Registries(new Http());

try {
    const target = targetOfRun();
    const requirement = target.version
        ? await publishedRequirement(target, target.version)
        : findSource(variable('PLUGIN_ROOT'), target.edition, target.name).halogen;
    const releases = await allowedReleases(registries, target.edition, requirement);
    console.log(`${target.name} requires Halogen ${requirement}, checked on ${releases.join(', ')}.`);
    output('halogen', releases);
} catch (error) {
    fail(error);
}

async function publishedRequirement({ edition, name }: Target, version: string): Promise<string> {
    const requirement =
        edition === 'rust'
            ? (await registries.crateVersions(name))?.find((found) => found.version === version)?.requires.halogen
            : goRequirement((await registries.goMod(name, version)) ?? '', HALOGEN.go);
    if (!requirement) {
        throw new Error(`${name} ${version} isn't published, or doesn't depend on ${HALOGEN[edition]}`);
    }
    return requirement;
}
