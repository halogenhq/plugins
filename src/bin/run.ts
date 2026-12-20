// Runs the check on each engine in turn, after one build, and writes each engine's result, for compatibility.yml.
// The fixture's or the kit's code runs here, in a job that holds no secret.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { ENGINES, LARAVEL, targetOfRun, type EngineId, type Target } from '../compatibility.ts';
import { resultOf } from '../checks.ts';
import type { Language } from '../names.ts';
import { HALOGEN } from '../packages.ts';
import { fail, variable } from '../report.ts';

type Results = Record<string, 'passed' | 'failed'>;

try {
    const target = targetOfRun();
    const halogen = variable('HALOGEN');
    const laravel = variable('LARAVEL');
    const results = target.mode === 'kit' ? await kit(target) : fixture(target, halogen, laravel);
    const record = process.env.RECORD;
    if (record) {
        const run = `${variable('GITHUB_SERVER_URL')}/${variable('GITHUB_REPOSITORY')}/actions/runs/${variable('GITHUB_RUN_ID')}${process.env.JOB_ID ? `/job/${process.env.JOB_ID}` : ''}`;
        const commit =
            target.mode === 'kit' ? output('git', ['rev-parse', 'HEAD'], variable('PLUGIN_ROOT')) : undefined;
        const result = resultOf(record, target, { halogen, laravel, results, run, at: new Date(), commit });
        mkdirSync('result', { recursive: true });
        writeFileSync(join('result', 'result.json'), `${JSON.stringify(result, undefined, 4)}\n`);
    }
    summarize(target, halogen, laravel, results);
    if (Object.values(results).includes('failed')) {
        process.exitCode = 1;
    }
} catch (error) {
    fail(error);
}

// The fixture, built once and tested on each engine, or once for a theme and an icon set.
function fixture(target: Target, halogen: string, laravel: string): Results {
    const cwd = variable('FIXTURE_ROOT');
    const env: Record<string, string> = {};
    if (target.language === 'go') {
        must('go', ['mod', 'tidy'], cwd);
        // Another module of the plugin's can raise the version that Go selects.
        for (const [module, wanted] of [
            [HALOGEN.go, halogen],
            [LARAVEL.go, laravel],
        ] as const) {
            const selected = output('go', ['list', '-m', '-f', '{{.Version}}', module], cwd);
            if (selected !== `v${wanted.replace(/^v/, '')}`) {
                throw new Error(`${target.name} needs ${module} ${selected}, so it can't be checked on ${wanted}`);
            }
        }
        env.PLUGIN_DIR = output('go', ['list', '-m', '-f', '{{.Dir}}', target.name], cwd);
    } else {
        must('cargo', ['test', '--no-run'], cwd);
    }
    const test = (extra: Record<string, string>) =>
        target.language === 'go'
            ? run('go', ['test', '-count=1', './...'], cwd, { ...env, ...extra })
            : run('cargo', ['test', '--no-fail-fast'], cwd, extra);
    if (target.mode === 'theme') {
        return { contract: test({}) };
    }
    if (target.mode === 'icon-set') {
        return { icons: test({}) };
    }
    return Object.fromEntries(target.engines.map((engine) => [engine, test({ DATABASE_URL: ENGINES[engine].url })]));
}

// A kit's application, from its repository: it builds, migrates and serves its first page on each engine.
async function kit(target: Target): Promise<Results> {
    const cwd = variable('PLUGIN_ROOT');
    if (spawnSync('test', ['-f', 'package.json'], { cwd }).status === 0) {
        must('npm', ['ci'], cwd);
        must('npm', ['run', 'build'], cwd);
    }
    const binary = { rust: ['cargo', 'run', '--quiet', '--'], go: ['./app'] }[target.language];
    if (target.language === 'go') {
        must('go', ['build', '-o', 'app', '.'], cwd);
    } else {
        must('cargo', ['build'], cwd);
    }
    must(binary[0]!, [...binary.slice(1), 'key:generate'], cwd);
    mkdirSync(join(cwd, 'storage/app'), { recursive: true });
    const results: Results = {};
    for (const engine of target.engines) {
        const env = { DATABASE_URL: kitDatabase(target, engine), SERVER_PORT: '8001' };
        const migrated = run(binary[0]!, [...binary.slice(1), 'migrate', '--force'], cwd, env) === 'passed';
        results[engine] = migrated && (await serves(binary, cwd, env)) ? 'passed' : 'failed';
    }
    return results;
}

// A file, since the application migrates and serves in two processes.
const KIT_SQLITE: Record<Language, string> = {
    rust: 'sqlite://storage/app/check.sqlite?mode=rwc',
    go: 'sqlite:storage/app/check.sqlite',
};

function kitDatabase(target: Target, engine: EngineId): string {
    return engine === 'sqlite' ? KIT_SQLITE[target.language] : ENGINES[engine].url;
}

async function serves(binary: string[], cwd: string, env: Record<string, string>): Promise<boolean> {
    const server = spawn(binary[0]!, binary.slice(1), { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
    try {
        for (let attempt = 0; attempt < 120; attempt++) {
            await sleep(1_000);
            try {
                const response = await fetch(`http://127.0.0.1:${env.SERVER_PORT}/`, { redirect: 'follow' });
                console.log(`GET / answered ${response.status} at ${response.url}`);
                return response.ok;
            } catch {
                // Not listening yet.
            }
        }
        return false;
    } finally {
        server.kill();
    }
}

function run(command: string, args: string[], cwd: string, env: Record<string, string> = {}): 'passed' | 'failed' {
    console.log(
        `::group::${[...Object.entries(env).map(([key, value]) => `${key}=${value}`), command, ...args].join(' ')}`,
    );
    const { status } = spawnSync(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'inherit' });
    console.log('::endgroup::');
    return status === 0 ? 'passed' : 'failed';
}

function must(command: string, args: string[], cwd: string): void {
    if (run(command, args, cwd) === 'failed') {
        throw new Error(`${command} ${args.join(' ')} failed`);
    }
}

function output(command: string, args: string[], cwd: string): string {
    const { status, stdout } = spawnSync(command, args, { cwd, encoding: 'utf8' });
    if (status !== 0) {
        throw new Error(`${command} ${args.join(' ')} failed`);
    }
    return stdout.trim();
}

function summarize(target: Target, halogen: string, laravel: string, results: Results): void {
    const summary = process.env.GITHUB_STEP_SUMMARY;
    const lines = [
        `### ${target.name} on Halogen ${halogen} and Laravel ${laravel}`,
        '',
        '| Check | Result |',
        '|---|---|',
        ...Object.entries(results).map(
            ([check, result]) => `| ${ENGINES[check as EngineId]?.name ?? check} | ${result} |`,
        ),
        '',
    ];
    if (summary) {
        appendFileSync(summary, `${lines.join('\n')}\n`);
    } else {
        console.log(lines.join('\n'));
    }
}
