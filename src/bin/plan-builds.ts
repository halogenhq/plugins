// Plans the builds of a pull request's listings, for build.yml.
import { planBuilds } from '../builds.ts';
import { Http } from '../http.ts';
import { readChange } from '../pull-request.ts';
import { Registries } from '../registries.ts';
import { commit, fail, output, report } from '../report.ts';

try {
    const change = readChange(process.cwd(), commit('BASE'), commit('HEAD'));
    const registries = new Registries(new Http({ token: process.env.GITHUB_TOKEN }));
    const { builds, problems } = await planBuilds(change, registries);
    report(problems);
    output('builds', builds);
} catch (error) {
    fail(error);
}
