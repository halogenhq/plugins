import { setTimeout as sleep } from 'node:timers/promises';

const ATTEMPTS = 3;
const TIMEOUT = 30_000;
// crates.io asks for one request a second and a way to reach who sends them.
const CRATES_API = 'https://crates.io/api/';
const CRATES_INTERVAL = 1_000;
const GITHUB_API = 'https://api.github.com/';
const USER_AGENT = process.env.GITHUB_ACTIONS
    ? 'halogen-plugins (https://github.com/halogenhq/plugins)'
    : 'plugin-index';

export interface HttpOptions {
    fetch?: typeof globalThis.fetch;
    token?: string | undefined;
    sleep?: (milliseconds: number) => Promise<unknown>;
}

// A 404 is `undefined` and any other failure throws, so that an outage never reads as a missing package.
export class Http {
    private readonly fetch: typeof globalThis.fetch;
    private readonly token: string | undefined;
    private readonly sleep: (milliseconds: number) => Promise<unknown>;
    private readonly answers = new Map<string, Promise<string | undefined>>();
    private cratesTurn: Promise<unknown> = Promise.resolve();

    constructor(options: HttpOptions = {}) {
        this.fetch = options.fetch ?? globalThis.fetch;
        this.token = options.token;
        this.sleep = options.sleep ?? sleep;
    }

    async json<T>(url: string): Promise<T | undefined> {
        const answer = await this.text(url);
        return answer === undefined ? undefined : (JSON.parse(answer) as T);
    }

    text(url: string, accept?: string): Promise<string | undefined> {
        const answer = this.answers.get(url) ?? this.get(url, accept, (response) => response.text());
        this.answers.set(url, answer);
        return answer;
    }

    // An archive or an image, which nothing asks for twice.
    async bytes(url: string): Promise<{ body: Buffer; type: string } | undefined> {
        return this.get(url, undefined, async (response) => ({
            body: Buffer.from(await response.arrayBuffer()),
            type: response.headers.get('content-type') ?? '',
        }));
    }

    async isPublic(url: string): Promise<boolean> {
        try {
            const response = await this.send(url, undefined);
            await response.body?.cancel();
            return response.ok;
        } catch {
            return false;
        }
    }

    // The body is read inside the attempt, so that an answer cut short is asked for again.
    private async get<T>(
        url: string,
        accept: string | undefined,
        read: (response: Response) => Promise<T>,
    ): Promise<T | undefined> {
        for (let attempt = 1; ; attempt++) {
            let failure: string;
            try {
                const response = await this.send(url, accept);
                if (response.ok) {
                    return await read(response);
                }
                await response.body?.cancel();
                if (response.status === 404 || response.status === 410) {
                    return undefined;
                }
                failure = `answered ${response.status}`;
                if (response.status !== 429 && response.status < 500) {
                    throw new Refused(`${url} ${failure}`);
                }
            } catch (error) {
                if (error instanceof Refused) {
                    throw error;
                }
                failure = `failed: ${error instanceof Error ? error.message : String(error)}`;
            }
            if (attempt === ATTEMPTS) {
                throw new Error(`${url} ${failure}`);
            }
            await this.sleep(2_000 * attempt);
        }
    }

    private async send(url: string, accept: string | undefined): Promise<Response> {
        if (url.startsWith(CRATES_API)) {
            const turn = this.cratesTurn;
            this.cratesTurn = turn.then(() => this.sleep(CRATES_INTERVAL));
            await turn;
        }
        const headers: Record<string, string> = { 'user-agent': USER_AGENT };
        if (accept) {
            headers.accept = accept;
        }
        if (this.token && url.startsWith(GITHUB_API)) {
            headers.authorization = `Bearer ${this.token}`;
        }
        return this.fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT) });
    }
}

class Refused extends Error {}
