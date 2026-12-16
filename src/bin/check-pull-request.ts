// Checks what a pull request changes in the directory's data, for listing.yml.
import { Http } from '../http.ts';
import { checkPullRequest, readChange } from '../pull-request.ts';
import { Registries } from '../registries.ts';
import { commit, fail, report, variable } from '../report.ts';

try {
    const change = readChange(process.cwd(), commit('BASE'), commit('HEAD'));
    const registries = new Registries(new Http({ token: process.env.GITHUB_TOKEN }));
    const { problems, notices } = await checkPullRequest(change, variable('AUTHOR'), registries);
    report(problems, notices);
    if (problems.length === 0) {
        console.log(change.ids.length > 0 ? `${change.ids.join(', ')}: every check passed.` : 'No listing changed.');
    }
} catch (error) {
    fail(error);
}
