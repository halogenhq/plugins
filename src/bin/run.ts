// Runs the check on each engine in turn, after one build, and writes each engine's result, for compatibility.yml.
// The fixture's or the kit's code runs here, in a job that holds no secret.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { databaseOf, ENGINES, LARAVEL, targetOfRun, type EngineId, type Target } from '../compatibility.ts';
import { resultOf } from '../checks.ts';
import type { Language } from '../names.ts';
import { HALOGEN } from '../packages.ts';
import { fail, variable } from '../report.ts';

type Results = Record<string, 'passed' | 'failed'>;

// A file, since the application migrates and serves in two processes.
const KIT_SQLITE = {
    rust: 'sqlite://storage/app/check.sqlite?mode=rwc',
    go: 'sqlite:storage/app/check.sqlite',
};

// Laravel's server takes the environment along only when it doesn't watch `.env`.
const SERVE: Record<Language, string[]> = { rust: [], go: [], php: ['serve', '--no-reload'] };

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
    } else if (target.language === 'php') {
        must('composer', ['update', '--no-interaction', '--no-progress'], cwd);
        if (target.mode === 'plugin' || target.mode === 'panel') {
            must('php', ['artisan', 'make:notifications-table'], cwd);
            must('php', ['artisan', 'check:publish-migrations'], cwd);
        }
    } else {
        must('cargo', ['test', '--no-run'], cwd);
    }
    const test = (extra: Record<string, string>) =>
        ({
            rust: () => run('cargo', ['test', '--no-fail-fast'], cwd, extra),
            go: () => run('go', ['test', '-count=1', './...'], cwd, { ...env, ...extra }),
            php: () => run('php', ['vendor/bin/phpunit', 'tests/Feature'], cwd, extra),
        })[target.language]();
    if (target.mode === 'theme') {
        return { contract: test({}) };
    }
    if (target.mode === 'icon-set') {
        return { icons: test({}) };
    }
    const database = (engine: EngineId): Record<string, string> =>
        target.language === 'php' ? databaseOf(engine, ':memory:') : { DATABASE_URL: ENGINES[engine].url };
    return Object.fromEntries(target.engines.map((engine) => [engine, test(database(engine))]));
}

// A kit's application, from its repository: it builds, migrates and serves its first page on each engine.
async function kit(target: Target): Promise<Results> {
    const cwd = variable('PLUGIN_ROOT');
    if (target.language === 'php') {
        must('composer', ['install', '--no-interaction', '--no-progress'], cwd);
        if (!existsSync(join(cwd, '.env'))) {
            copyFileSync(join(cwd, '.env.example'), join(cwd, '.env'));
        }
    }
    if (spawnSync('test', ['-f', 'package.json'], { cwd }).status === 0) {
        must('npm', ['ci'], cwd);
        must('npm', ['run', 'build'], cwd);
    }
    const binary = { rust: ['cargo', 'run', '--quiet', '--'], go: ['./app'], php: ['php', 'artisan'] }[target.language];
    if (target.language === 'go') {
        must('go', ['build', '-o', 'app', '.'], cwd);
    } else if (target.language === 'rust') {
        must('cargo', ['build'], cwd);
    }
    must(binary[0]!, [...binary.slice(1), 'key:generate'], cwd);
    mkdirSync(join(cwd, 'storage/app'), { recursive: true });
    const results: Results = {};
    for (const engine of target.engines) {
        const env = { ...kitDatabase(target.language, engine, cwd), SERVER_PORT: '8001' };
        const migrated = run(binary[0]!, [...binary.slice(1), 'migrate', '--force'], cwd, env) === 'passed';
        results[engine] =
            migrated && (await serves([...binary, ...SERVE[target.language]], cwd, env)) ? 'passed' : 'failed';
    }
    return results;
}

function kitDatabase(language: Language, engine: EngineId, cwd: string): Record<string, string> {
    if (language === 'php') {
        const file = resolve(cwd, 'storage/app/check.sqlite');
        writeFileSync(file, '', { flag: 'a' });
        return databaseOf(engine, file);
    }
    return { DATABASE_URL: engine === 'sqlite' ? KIT_SQLITE[language] : ENGINES[engine].url };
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
        // Laravel's server stops the one that it started first, and the next engine takes the port.
        while (server.exitCode === null && server.signalCode === null) {
            await sleep(100);
        }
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
