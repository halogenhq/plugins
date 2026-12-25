import assert from 'node:assert/strict';
import { test } from 'node:test';

import { callOf, planBuilds } from '../src/builds.ts';
import type { Change } from '../src/pull-request.ts';
import type { Listing } from '../src/toml.ts';
import { GO, listingOf, missing, ok, PHP, published, registriesOf, type Answer } from './support.ts';

const WORKFLOW = 'https://api.github.com/repos/acme/halogen-link-checker/contents/.github/workflows/compatibility.yml';
const CHECK = 'halogenhq/plugins/.github/workflows/compatibility.yml@v2';

function workflow(...jobs: string[]): string {
    return `name: compatibility\non:\n  pull_request:\njobs:\n${jobs.join('')}`;
}

function job(name: string, language: string, path: string, plugin: string): string {
    return `  ${name}:\n    uses: ${CHECK}\n    with:\n      language: ${language}\n      package: ${path}\n      plugin: ${plugin}\n`;
}

const called = workflow(
    job('rust', 'rust', 'halogen-link-checker', 'halogen_link_checker::LinkChecker'),
    job('go', 'go', GO, 'linkchecker.New'),
);

function changeOf(listing: Listing): Change {
    const directory = { listings: new Map(), authors: new Map(), problems: [] };
    const after = { listings: new Map([[listing.id, listing]]), authors: new Map(), problems: [] };
    return { ids: [listing.id], logins: [], before: directory, after, problems: [] };
}

function plan(listing: Listing, answers: Record<string, Answer>) {
    return planBuilds(changeOf(listing), registriesOf({ ...published(), ...answers }));
}

test("each package's latest release is built as its own workflow asks", async () => {
    const { builds, problems } = await plan(listingOf(), { [WORKFLOW]: ok(called) });
    assert.deepEqual(problems, []);
    assert.deepEqual(builds, [
        {
            language: 'rust',
            package: 'halogen-link-checker',
            plugin: 'halogen_link_checker::LinkChecker',
            renderers: '',
            version: '0.2.0',
            mode: 'plugin',
        },
        { language: 'go', package: GO, plugin: 'linkchecker.New', renderers: '', version: 'v0.2.1', mode: 'plugin' },
    ]);
});

test("a Composer package's latest release is built from the workflow of its source", async () => {
    const plugin = 'Acme\\LinkChecker\\LinkChecker::make';
    const { builds, problems } = await plan(listingOf({ languages: { php: { package: PHP } } }), {
        [WORKFLOW]: ok(workflow(job('php', 'php', PHP, plugin))),
    });
    assert.deepEqual(problems, []);
    assert.deepEqual(builds, [
        { language: 'php', package: PHP, plugin, renderers: '', version: '0.2.0', mode: 'plugin' },
    ]);
});

test('a package without the workflow, or with an input that is more than a name, is a problem', async () => {
    const absent = await plan(listingOf(), { [WORKFLOW]: missing });
    assert.equal(absent.builds.length, 0);
    assert.match(
        absent.problems.map(({ message }) => message).join(),
        /has no \.github\/workflows\/compatibility\.yml/,
    );
    const injected = workflow(job('rust', 'rust', 'halogen-link-checker', '"a::B; fn x() {}"'));
    const listing = listingOf({ languages: { rust: { crate: 'halogen-link-checker' } } });
    const { builds, problems } = await plan(listing, { [WORKFLOW]: ok(injected) });
    assert.equal(builds.length, 0);
    assert.match(problems.map(({ message }) => message).join(), /`plugin` is a path such as/);
});

test('an abandoned listing is left alone, and each type is checked in its mode', async () => {
    assert.deepEqual(await plan(listingOf({ abandoned: true }), {}), { builds: [], problems: [] });
    const theme = await plan(listingOf({ type: 'theme' }), { [WORKFLOW]: ok(called) });
    assert.deepEqual(
        theme.builds.map(({ mode }) => mode),
        ['theme', 'theme'],
    );
    const starter = 'https://github.com/acme/newsroom-starter';
    const kit = listingOf({ type: 'kit', languages: { rust: { starter }, go: { starter: `${starter}-go` } } });
    const { builds } = await plan(kit, {
        'https://api.github.com/repos/acme/newsroom-starter': ok({
            full_name: 'acme/newsroom-starter',
            private: false,
        }),
        'https://api.github.com/repos/acme/newsroom-starter-go': missing,
    });
    assert.deepEqual(builds, [
        { language: 'rust', package: 'acme/newsroom-starter', plugin: '', renderers: '', version: '', mode: 'kit' },
    ]);
});

test("a Go constructor over the plugin's own user type is read from the workflow", () => {
    const plugin = 'linkchecker.New[linkchecker.CheckUser]';
    assert.equal(callOf(workflow(job('go', 'go', GO, plugin)), GO, 'plugin')?.plugin, plugin);
});

test("a plugin's job may ask for the panel mode, and no other", () => {
    const asked = (mode: string) =>
        `${workflow(job('php', 'php', PHP, 'Acme\\Drafts\\CheckDrafts::on'))}      mode: ${mode}\n`;
    assert.equal(callOf(asked('panel'), PHP, 'plugin')?.mode, 'panel');
    assert.equal(callOf(asked('theme'), PHP, 'plugin')?.mode, 'plugin');
    assert.equal(callOf(asked('panel'), PHP, 'theme')?.mode, 'theme');
});

test("only a call of the directory's check for the package counts", () => {
    assert.equal(callOf(called, 'halogen-other', 'plugin'), undefined);
    assert.equal(callOf(called.replaceAll('halogenhq/plugins', 'eve/plugins'), GO, 'plugin'), undefined);
    assert.equal(callOf('jobs: [', GO, 'plugin'), undefined);
    assert.equal(callOf('', GO, 'plugin'), undefined);
    assert.equal(callOf('jobs:\n  a:\n  b: 1\n', GO, 'plugin'), undefined);
});
