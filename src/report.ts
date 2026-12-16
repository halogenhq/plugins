import * as core from '@actions/core';

import type { Problem } from './directory.ts';

const inActions = process.env.GITHUB_ACTIONS === 'true';

export function report(problems: Problem[], notices: Problem[] = []): void {
    for (const { file, message } of notices) {
        if (inActions) {
            core.notice(message, { file });
        } else {
            console.log(lineOf(file, message));
        }
    }
    for (const { file, message } of problems) {
        if (inActions) {
            // Both hold a pull request's text: the toolkit escapes it, so that it can't write a workflow command.
            core.error(message, { file });
        } else {
            console.error(lineOf(file, message));
        }
    }
    if (problems.length > 0) {
        process.exitCode = 1;
    }
}

function lineOf(file: string, message: string): string {
    return file ? `${file}: ${message}` : message;
}

export function output(name: string, value: unknown): void {
    if (inActions) {
        core.setOutput(name, JSON.stringify(value));
    } else {
        console.log(JSON.stringify(value, undefined, 4));
    }
}

export function variable(name: string): string {
    const value = process.env[name];
    if (value === undefined) {
        throw new Error(`${name} isn't set`);
    }
    return value;
}

export function commit(name: string): string {
    const value = variable(name);
    if (!/^[0-9a-f]{40}$/.test(value)) {
        throw new Error(`${name} isn't a commit's SHA`);
    }
    return value;
}

export function fail(error: unknown): void {
    core.setFailed(error instanceof Error ? error.message : String(error));
}
