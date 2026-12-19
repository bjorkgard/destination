#!/usr/bin/env node
/**
 * Load test: plays rooms of guest players over HTTP and Reverb the way browsers do, and reports latency and errors.
 *
 * Run it only against a site whose owner has agreed to it, at a quiet hour, and watch the server while it runs. It
 * creates real data: every room is a game row with its seats, events and queued deadline jobs, and every player a
 * session. The rooms are left unfinished when the run ends, and CleanGames removes them after 7 days.
 *
 * Usage (tested on Node 26, which has fetch and WebSocket built in; no dependencies):
 *
 *   node tests/Load/load-test.mjs --url=http://localhost:8000 --rooms=3 --duration=60 --ramp=10 --think=0.5-1
 *   SITE_PASSWORD=… node tests/Load/load-test.mjs --url=https://example.org --out=load.json
 *
 * Options, as flags or as LOAD_<NAME> in the environment (LOAD_ROOMS=25):
 *   --url              The site, without a trailing path. Required.
 *   --rooms=25         Rooms played at the same time.
 *   --players=4        Guest players in each room, 2 to 5.
 *   --ramp=120         Seconds over which the rooms start.
 *   --duration=600     Seconds the whole run lasts, ramp included.
 *   --think=5-12       Seconds a player thinks before each move, at random in this range.
 *   --out=<path>       Where the JSON summary goes. Defaults to a file in the system's temporary folder.
 *   --reverb-key, --reverb-host, --reverb-port, --reverb-scheme
 *                      The socket server, when the built page does not tell it.
 *
 * SITE_PASSWORD is read from the environment only, when the site asks for one. It and the cookies are never printed.
 *
 * The run stops early when more than 5 % of the requests fail. A room whose game ends starts a new room, so the load
 * stays steady.
 */

import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const options = readOptions(process.argv.slice(2));
const origin = new URL(options.url).origin;
const metrics = {
    latency: {},
    statuses: {},
    requests: 0,
    errors: 0,
    rateLimited: 0,
    networkErrors: 0,
    sockets: { connected: 0, connectFailures: 0, disconnects: 0, events: 0 },
    eventToState: [],
    polls: 0,
    actions: 0,
    conflicts: 0,
    roomsCreated: 0,
    gamesStarted: 0,
    gamesFinished: 0,
};
/** How often to ask while the socket is down, as the client does, in milliseconds. */
const POLL_INTERVAL = 5000;
const REQUEST_TIMEOUT = 30000;
const ERROR_RATE_LIMIT = 0.05;
const startedAt = Date.now();
let stopReason = null;
const stopWaiters = new Set();

class FatalError extends Error {}

// ---- Options ----

function readOptions(argv) {
    const flags = Object.fromEntries(
        argv.map((arg) => {
            const [name, ...value] = arg.replace(/^--/, '').split('=');

            return [name, value.join('=')];
        }),
    );
    const read = (name, fallback) =>
        flags[name] ??
        process.env[`LOAD_${name.toUpperCase().replaceAll('-', '_')}`] ??
        fallback;
    const [thinkMin, thinkMax = thinkMin] = read('think', '5-12')
        .split('-')
        .map(Number);
    const chosen = {
        url: read('url'),
        rooms: Number(read('rooms', 25)),
        players: Number(read('players', 4)),
        ramp: Number(read('ramp', 120)),
        duration: Number(read('duration', 600)),
        thinkMin,
        thinkMax,
        out: read(
            'out',
            join(tmpdir(), `load-test-${new Date().toISOString()}.json`),
        ),
        reverb: {
            key: read('reverb-key'),
            host: read('reverb-host'),
            port: read('reverb-port'),
            scheme: read('reverb-scheme'),
        },
    };

    if (!chosen.url) {
        console.error('Give the site with --url. Read the top of this file.');
        process.exit(2);
    }

    if (!(chosen.players >= 2 && chosen.players <= 5)) {
        console.error('--players must be 2 to 5.');
        process.exit(2);
    }

    return chosen;
}

// ---- Stopping and waiting ----

const isRunning = () => stopReason === null;

function stop(reason) {
    if (stopReason === null) {
        stopReason = reason;
        stopWaiters.forEach((wake) => wake());
    }
}

/** Waits the time, or less when the run stops. */
function sleep(ms) {
    return new Promise((resolve) => {
        const done = () => {
            clearTimeout(timer);
            stopWaiters.delete(done);
            resolve();
        };
        const timer = setTimeout(done, ms);

        stopWaiters.add(done);
    });
}

const randomIn = (min, max) => min + Math.random() * (max - min);
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

/** A promise that someone else settles. */
function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
    });

    promise.catch(() => {});

    return { promise, resolve, reject };
}

// ---- Metrics ----

function record(kind, ms, status) {
    (metrics.latency[kind] ??= []).push(ms);
    metrics.statuses[status] = (metrics.statuses[status] ?? 0) + 1;
    metrics.requests++;

    if (status === 429) {
        metrics.rateLimited++;
    }

    // A conflict is the game moving on while the player thought, which the client expects.
    if (
        status === 'network' ||
        status === 'timeout' ||
        (status >= 400 && status !== 409)
    ) {
        metrics.errors++;
    }
}

function percentiles(values) {
    if (values.length === 0) {
        return { count: 0 };
    }

    const sorted = values.toSorted((a, b) => a - b);
    const at = (share) =>
        Math.round(
            sorted[
                Math.min(
                    sorted.length - 1,
                    Math.ceil(share * sorted.length) - 1,
                )
            ],
        );

    return {
        count: sorted.length,
        p50: at(0.5),
        p95: at(0.95),
        p99: at(0.99),
        max: Math.round(sorted.at(-1)),
    };
}

const minutesSinceStart = () => (Date.now() - startedAt) / 60000;

function summary() {
    return {
        url: origin,
        startedAt: new Date(startedAt).toISOString(),
        finishedAt: new Date().toISOString(),
        stoppedBecause: stopReason,
        options: {
            rooms: options.rooms,
            players: options.players,
            ramp: options.ramp,
            duration: options.duration,
            think: [options.thinkMin, options.thinkMax],
        },
        elapsedSeconds: Math.round((Date.now() - startedAt) / 1000),
        latencyMs: Object.fromEntries(
            Object.entries(metrics.latency).map(([kind, values]) => [
                kind,
                percentiles(values),
            ]),
        ),
        statuses: metrics.statuses,
        requests: metrics.requests,
        errors: metrics.errors,
        errorRate: metrics.requests && metrics.errors / metrics.requests,
        rateLimited: metrics.rateLimited,
        networkErrors: metrics.networkErrors,
        sockets: metrics.sockets,
        eventToStateMs: percentiles(metrics.eventToState),
        fallbackPolls: metrics.polls,
        actions: metrics.actions,
        actionsPerMinute: Math.round(metrics.actions / minutesSinceStart()),
        conflicts: metrics.conflicts,
        roomsCreated: metrics.roomsCreated,
        gamesStarted: metrics.gamesStarted,
        gamesFinished: metrics.gamesFinished,
    };
}

function progressLine() {
    const p95 = (kind) => percentiles(metrics.latency[kind] ?? []).p95 ?? '-';

    console.log(
        `[${Math.round((Date.now() - startedAt) / 1000)}s] actions ${metrics.actions}` +
            ` (${Math.round(metrics.actions / minutesSinceStart())}/min), requests ${metrics.requests},` +
            ` errors ${metrics.errors}, 429 ${metrics.rateLimited}, p95 action ${p95('action')} ms,` +
            ` p95 state ${p95('state')} ms, sockets ${metrics.sockets.connected - metrics.sockets.disconnects}` +
            ` open, games ${metrics.gamesStarted} started / ${metrics.gamesFinished} finished`,
    );
}

// ---- HTTP, one browser per player ----

const PAGE_PATTERN =
    /<script data-page="app" type="application\/json">(.*?)<\/script>/s;

class Browser {
    cookies = new Map();
    inertiaVersion = null;

    cookieHeader() {
        return [...this.cookies]
            .map(([name, value]) => `${name}=${value}`)
            .join('; ');
    }

    keepCookies(response) {
        for (const line of response.headers.getSetCookie()) {
            const [pair, ...attributes] = line.split(';');
            const name = pair.slice(0, pair.indexOf('='));
            const isGone = attributes.some((attribute) =>
                /^\s*max-age=0\s*$/i.test(attribute),
            );

            if (isGone) {
                this.cookies.delete(name);
            } else {
                this.cookies.set(name, pair.slice(pair.indexOf('=') + 1));
            }
        }
    }

    /**
     * Sends a request and follows its redirects, as a browser does. Kinds: page (a full load), visit (an Inertia
     * request for a page), and json (the game's own requests). The answer is the final response with its parsed body.
     */
    async request(kind, metric, method, path, data) {
        const began = performance.now();
        let url = new URL(path, origin);
        let status = 'network';

        try {
            for (let hop = 0; hop < 6; hop++) {
                const response = await fetch(url, {
                    method,
                    headers: this.headers(kind, data !== undefined),
                    body: data === undefined ? undefined : JSON.stringify(data),
                    redirect: 'manual',
                    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
                });

                this.keepCookies(response);
                status = response.status;
                const location = response.headers.get('location');

                if (status >= 300 && status < 400 && location) {
                    url = new URL(location, url);
                    method = 'GET';
                    data = undefined;
                    await response.body?.cancel();

                    if (
                        url.pathname === '/site-password' &&
                        path !== '/site-password'
                    ) {
                        throw new FatalError(
                            'The site asks for its password. Set SITE_PASSWORD in the environment.',
                        );
                    }

                    continue;
                }

                // A new deploy changed the assets. The browser then loads the page in full.
                if (
                    status === 409 &&
                    response.headers.get('x-inertia-location')
                ) {
                    await response.body?.cancel();
                    kind = 'page';
                    url = new URL(
                        response.headers.get('x-inertia-location'),
                        url,
                    );
                    continue;
                }

                const text = await response.text();

                return { status, url, body: parseBody(kind, text) };
            }

            throw new Error(`Too many redirects from ${path}.`);
        } catch (error) {
            if (status === 'network') {
                metrics.networkErrors++;
            } else if (error.name === 'TimeoutError') {
                // The answer began but did not finish in time; it is not a success.
                status = 'timeout';
            }

            throw error;
        } finally {
            record(metric, performance.now() - began, status);
        }
    }

    headers(kind, hasBody) {
        const headers = {
            Cookie: this.cookieHeader(),
            'User-Agent': 'load-test',
        };
        const xsrf = this.cookies.get('XSRF-TOKEN');

        if (xsrf !== undefined) {
            headers['X-XSRF-TOKEN'] = decodeURIComponent(xsrf);
        }

        if (hasBody) {
            headers['Content-Type'] = 'application/json';
        }

        if (kind === 'page') {
            headers.Accept = 'text/html';
        } else if (kind === 'visit') {
            Object.assign(headers, {
                Accept: 'text/html, application/xhtml+xml',
                'X-Inertia': 'true',
                'X-Inertia-Version': this.inertiaVersion ?? '',
                'X-Requested-With': 'XMLHttpRequest',
            });
        } else {
            headers.Accept = 'application/json';
            headers['X-Requested-With'] = 'XMLHttpRequest';
        }

        return headers;
    }

    /** Loads a page in full, or as Inertia does after the first load. The answer is the page's component and props. */
    async page(metric, method, path, data) {
        const answer = await this.request(
            this.inertiaVersion === null ? 'page' : 'visit',
            metric,
            method,
            path,
            data,
        );

        if (answer.status >= 400 || answer.body?.component === undefined) {
            throw new Error(`${metric} ${path} answered ${answer.status}.`);
        }

        this.inertiaVersion = answer.body.version;

        return answer.body;
    }

    async signIn() {
        const password = process.env.SITE_PASSWORD;

        if (!password) {
            return;
        }

        await this.page('page', 'GET', '/site-password');
        const answer = await this.request(
            'visit',
            'password',
            'POST',
            '/site-password',
            {
                password,
            },
        );

        if (new URL(answer.url).pathname === '/site-password') {
            throw new FatalError('The site did not take SITE_PASSWORD.');
        }
    }
}

function parseBody(kind, text) {
    try {
        if (kind === 'page') {
            const match = PAGE_PATTERN.exec(text);

            return match ? JSON.parse(match[1]) : { html: text };
        }

        return JSON.parse(text);
    } catch {
        return null;
    }
}

// ---- Reverb, over the Pusher protocol ----

const BUILT_PATTERN =
    /broadcaster:\s*[`"']reverb[`"'],\s*key:\s*[`"']([^`"']+)[`"'],\s*wsHost:\s*[`"']([^`"']+)[`"'],\s*wsPort:\s*[`"']?(\d+)[`"']?,\s*wssPort:\s*[`"']?(\d+)[`"']?,\s*forceTLS:\s*(!0|!1|true|false)/;
const DEV_PATTERN = /import\.meta\.env\s*=\s*(\{[^;]*?\});/;

/** Finds the socket server the way the browser does: in the script that the page loads, or in what it imports. */
async function findReverb() {
    const flags = options.reverb;
    let found = {};

    if (!(flags.key && flags.host && flags.port && flags.scheme)) {
        found = (await reverbFromScripts()) ?? {};
    }

    const reverb = {
        key: flags.key ?? found.key,
        host: flags.host ?? found.host,
        port: flags.port ?? found.port,
        scheme: flags.scheme ?? found.scheme,
    };

    return reverb.key && reverb.host && reverb.port && reverb.scheme
        ? reverb
        : null;
}

async function reverbFromScripts() {
    const html = await fetch(origin, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    })
        .then((response) => response.text())
        .catch(() => '');
    const sources = [
        ...html.matchAll(
            /<(?:script[^>]+src|link[^>]+href)="([^"]+\.(?:js|tsx?)[^"]*)"/g,
        ),
    ].map((match) => new URL(match[1], origin).href);
    const seen = new Set();

    while (sources.length > 0 && seen.size < 40) {
        const source = sources.shift();

        if (seen.has(source)) {
            continue;
        }

        seen.add(source);
        const code = await fetch(source, {
            signal: AbortSignal.timeout(REQUEST_TIMEOUT),
        })
            .then((response) => response.text())
            .catch(() => '');
        const built = BUILT_PATTERN.exec(code);

        if (built) {
            const isTls =
                built[5] === '!0' ||
                built[5] === 'true' ||
                origin.startsWith('https:');

            return {
                key: built[1],
                host: built[2],
                port: isTls ? built[4] : built[3],
                scheme: isTls ? 'https' : 'http',
            };
        }

        const dev = DEV_PATTERN.exec(code);

        if (dev?.[1].includes('VITE_REVERB_APP_KEY')) {
            const env = JSON.parse(dev[1]);

            return {
                key: env.VITE_REVERB_APP_KEY,
                host: env.VITE_REVERB_HOST,
                port: env.VITE_REVERB_PORT,
                scheme: env.VITE_REVERB_SCHEME ?? 'https',
            };
        }

        // The Vite dev server keeps the setup of Echo in a module that the entry imports.
        for (const match of code.matchAll(
            /from\s*["']([^"']*echo[^"']*)["']/gi,
        )) {
            sources.push(new URL(match[1], source).href);
        }
    }

    return null;
}

/** One socket per player for the whole run, as Echo keeps one per tab. It connects again when it drops. */
class Socket {
    channels = new Map();
    isOpen = false;
    ws = null;
    /** Each failed connection waits longer before the next, up to 30 s, as Pusher's client does. */
    retryDelay = 1000;

    constructor(reverb, browser) {
        this.reverb = reverb;
        this.browser = browser;
    }

    connect() {
        if (this.reverb === null || !isRunning()) {
            return;
        }

        const { key, host, port, scheme } = this.reverb;
        const url = `${scheme === 'https' ? 'wss' : 'ws'}://${host}:${port}/app/${key}?protocol=7&client=js&version=8.6.0&flash=false`;
        // The gate in front of the socket reads the same cookie as the site.
        const headers = { Origin: origin };

        if (host === new URL(origin).hostname) {
            headers.Cookie = this.browser.cookieHeader();
        }

        let wasOpened = false;
        let lastHeard = Date.now();
        let pinger = null;
        const ws = new WebSocket(url, { headers });

        this.ws = ws;
        ws.onmessage = ({ data }) => {
            lastHeard = Date.now();
            const message = JSON.parse(data);

            if (message.event === 'pusher:connection_established') {
                wasOpened = true;
                this.retryDelay = 1000;
                this.isOpen = true;
                metrics.sockets.connected++;
                const timeout =
                    (JSON.parse(message.data).activity_timeout ?? 30) * 1000;

                pinger = setInterval(() => {
                    if (Date.now() - lastHeard > timeout + 30000) {
                        ws.close();
                    } else if (Date.now() - lastHeard > timeout) {
                        ws.send(
                            JSON.stringify({ event: 'pusher:ping', data: {} }),
                        );
                    }
                }, 5000);
                this.channels.forEach((_, channel) =>
                    this.send('pusher:subscribe', { channel }),
                );
            } else if (message.event === 'pusher:ping') {
                this.send('pusher:pong', {});
            } else if (
                message.event === 'pusher_internal:subscription_succeeded'
            ) {
                this.channels.get(message.channel)?.onSubscribed();
            } else if (message.event === 'App\\Events\\GameChanged') {
                metrics.sockets.events++;
                this.channels
                    .get(message.channel)
                    ?.onVersion(JSON.parse(message.data).version);
            }
        };
        ws.onclose = () => {
            clearInterval(pinger);
            this.isOpen = false;

            if (!isRunning()) {
                return;
            }

            if (wasOpened) {
                metrics.sockets.disconnects++;
            } else {
                metrics.sockets.connectFailures++;
            }

            setTimeout(() => this.connect(), this.retryDelay);
            this.retryDelay = Math.min(this.retryDelay * 2, 30000);
        };
        ws.onerror = () => {};
    }

    send(event, data) {
        if (this.isOpen) {
            this.ws.send(JSON.stringify({ event, data }));
        }
    }

    subscribe(channel, listener) {
        this.channels.set(channel, listener);
        this.send('pusher:subscribe', { channel });
    }

    unsubscribe(channel) {
        this.channels.delete(channel);
        this.send('pusher:unsubscribe', { channel });
    }

    close() {
        this.ws?.close();
    }
}

/**
 * Follows a lobby or a game as resources/js/hooks/use-updates.ts does: the socket only tells that there is a newer
 * version, and then the player asks for its own view. While the socket is down, it asks every few seconds.
 */
class Follower {
    wanted = 0;
    isAsking = false;
    isPaused = false;
    /** When the oldest news that no answer has covered yet arrived. */
    newsAt = null;

    constructor({ socket, channel, version, ask, onAnswer }) {
        Object.assign(this, { socket, channel, version, ask, onAnswer });
        socket.subscribe(channel, {
            onVersion: (version) => {
                this.newsAt ??= performance.now();
                this.want(version);
            },
            onSubscribed: () => this.want(Infinity),
        });
        this.poller = setInterval(() => {
            if (!socket.isOpen) {
                metrics.polls++;
                this.want(Infinity);
            }
        }, POLL_INTERVAL);
    }

    want(version) {
        this.wanted = Math.max(this.wanted, version);
        void this.pump();
    }

    async pump() {
        if (this.isAsking || this.isPaused || !isRunning()) {
            return;
        }

        // The player's own move already showed this version.
        if (this.wanted <= this.version) {
            this.newsAt = null;

            return;
        }

        const newsAt = this.newsAt;

        this.isAsking = true;
        this.wanted = 0;
        this.newsAt = null;

        try {
            const answer = await this.ask();

            if (newsAt !== null) {
                metrics.eventToState.push(performance.now() - newsAt);
            }

            this.onAnswer(answer);
        } catch (error) {
            if (error instanceof FatalError) {
                stop(error.message);
            }

            // Asking again soon, as the client does after a failed request.
            setTimeout(() => this.want(Infinity), POLL_INTERVAL);
        } finally {
            this.isAsking = false;
        }

        void this.pump();
    }

    end() {
        clearInterval(this.poller);
        this.socket.unsubscribe(this.channel);
    }
}

// ---- Playing ----

/** A wake-up for whoever waits for news. */
class Signal {
    waiters = [];

    wait(ms) {
        return Promise.race([
            new Promise((resolve) => this.waiters.push(resolve)),
            sleep(ms),
        ]);
    }

    notify() {
        this.waiters.splice(0).forEach((resolve) => resolve());
    }
}

const isOver = (game) => game.results !== null || game.status === 'finished';

/**
 * Like a simple person: claims a route when one is affordable, keeps trips when asked, and otherwise draws cards. Any
 * legal action when none of those is.
 */
function chooseAction(legalActions) {
    const indexes = (...kinds) =>
        legalActions.flatMap((action, index) =>
            kinds.includes(action.kind) ? [index] : [],
        );

    for (const kinds of [
        ['claim_route'],
        ['keep_trips'],
        ['draw_blind', 'draw_face_up'],
    ]) {
        const found = indexes(...kinds);

        if (found.length > 0) {
            return pickRandom(found);
        }
    }

    return Math.floor(Math.random() * legalActions.length);
}

class Player {
    constructor(table, seat, reverb) {
        this.name = `Load ${table + 1}-${seat + 1}`;
        this.browser = new Browser();
        this.socket = new Socket(reverb, this.browser);
        this.isFirstRound = true;
    }

    async start() {
        await this.browser.signIn();
        await this.browser.page('page', 'GET', '/');
        this.socket.connect();
    }

    /** Hosts a room: creates it, waits for the others, and starts it. */
    async host(round) {
        await this.browser.page(
            'visit',
            'GET',
            '/games/destination-goteborg/rooms',
        );
        let page = await this.browser.page(
            'create',
            'POST',
            '/games/destination-goteborg/rooms',
            {
                name: this.name,
            },
        );

        if (page.props.room === null || page.props.room === undefined) {
            throw new Error(
                `Creating a room led to ${page.component} (${page.props.status}).`,
            );
        }

        metrics.roomsCreated++;
        round.code.resolve(page.props.code);
        page = await this.waitInLobby(
            page,
            (room) => room.seats.length >= options.players,
        );

        if (!isRunning()) {
            return;
        }

        if (page.component === 'destination-goteborg/pages/rooms/show') {
            page = await this.browser.page(
                'start',
                'POST',
                `/games/destination-goteborg/rooms/${page.props.code}/start`,
            );
        }

        if (page.component !== 'destination-goteborg/pages/games/show') {
            throw new Error(`Starting the room led to ${page.component}.`);
        }

        metrics.gamesStarted++;

        if (isOver(await this.play(page.props.game))) {
            metrics.gamesFinished++;
        }
    }

    /** Joins by the code, as someone who opened the link that the host shared. */
    async join(round) {
        const code = await round.code.promise;

        // Opening the shared link is a full load of the page.
        this.browser.inertiaVersion = null;
        await this.browser.page(
            'page',
            'GET',
            `/games/destination-goteborg/rooms/${code}`,
        );
        let page = await this.browser.page(
            'join',
            'POST',
            `/games/destination-goteborg/rooms/${code}/seats`,
            {
                name: this.name,
            },
        );

        if (
            page.component === 'destination-goteborg/pages/rooms/show' &&
            page.props.status !== 'lobby'
        ) {
            throw new Error(`Joining the room led to ${page.props.status}.`);
        }

        page = await this.waitInLobby(page, () => false);

        if (!isRunning()) {
            return;
        }

        if (page.component !== 'destination-goteborg/pages/games/show') {
            throw new Error(`The lobby led to ${page.component}.`);
        }

        await this.play(page.props.game);
    }

    /** Waits until the game starts, or until the room is ready for the host to start it. */
    async waitInLobby(page, isReady) {
        const news = new Signal();
        const follower = new Follower({
            socket: this.socket,
            channel: `games.${page.props.room.id}`,
            version: page.props.room.version,
            ask: () =>
                this.browser.page(
                    'visit',
                    'GET',
                    `/games/destination-goteborg/rooms/${page.props.code}`,
                ),
            onAnswer: (answer) => {
                page = answer;
                follower.version = answer.props.room?.version ?? Infinity;
                news.notify();
            },
        });

        try {
            while (
                isRunning() &&
                page.component === 'destination-goteborg/pages/rooms/show'
            ) {
                if (page.props.room === null) {
                    throw new Error(`The room became ${page.props.status}.`);
                }

                if (isReady(page.props.room)) {
                    break;
                }

                await news.wait(POLL_INTERVAL);
            }
        } finally {
            follower.end();
        }

        return page;
    }

    /** Plays one game to its end, or until the run stops. The answer is the game as last seen. */
    async play(started) {
        let game = started;
        const news = new Signal();
        const show = (next) => {
            if (next.version >= game.version) {
                game = next;
                follower.version = next.version;
                news.notify();
            }
        };
        const follower = new Follower({
            socket: this.socket,
            channel: `games.${game.id}`,
            version: game.version,
            ask: async () =>
                (
                    await this.json(
                        'state',
                        'GET',
                        `/games/destination-goteborg/matches/${game.id}/state?since=${game.version}`,
                    )
                ).body,
            onAnswer: show,
        });

        try {
            while (isRunning() && !isOver(game)) {
                if (game.legalActions.length === 0) {
                    await news.wait(POLL_INTERVAL);
                    continue;
                }

                await sleep(
                    randomIn(options.thinkMin, options.thinkMax) * 1000,
                );

                // The game may have moved on while the player thought.
                if (!isRunning() || game.legalActions.length === 0) {
                    continue;
                }

                follower.isPaused = true;

                try {
                    const answer = await this.browser
                        .request(
                            'json',
                            'action',
                            'POST',
                            `/games/destination-goteborg/matches/${game.id}/actions`,
                            {
                                version: game.version,
                                action: chooseAction(game.legalActions),
                            },
                        )
                        .catch((error) => {
                            if (error instanceof FatalError) {
                                throw error;
                            }

                            return null;
                        });

                    if (answer?.status === 200) {
                        metrics.actions++;
                        show(answer.body);
                    } else if (answer?.status === 409) {
                        metrics.conflicts++;
                        show(answer.body);
                    } else {
                        // Rejected or lost: ask for the game again, as the client does after a failure.
                        await sleep(POLL_INTERVAL);
                        follower.want(Infinity);
                    }
                } finally {
                    follower.isPaused = false;
                    void follower.pump();
                }
            }
        } finally {
            follower.end();
        }

        return game;
    }

    async json(metric, method, path, data) {
        const answer = await this.browser.request(
            'json',
            metric,
            method,
            path,
            data,
        );

        if (answer.status >= 400 && answer.status !== 409) {
            throw new Error(`${metric} ${path} answered ${answer.status}.`);
        }

        return answer;
    }
}

/** One room after another for the same players, the first of them hosting. */
async function runTable(table, reverb) {
    const players = Array.from(
        { length: options.players },
        (_, seat) => new Player(table, seat, reverb),
    );

    try {
        await Promise.all(players.map((player) => player.start()));

        while (isRunning()) {
            const round = { code: deferred() };
            const results = await Promise.allSettled(
                players.map((player, seat) =>
                    (seat === 0
                        ? player.host(round)
                        : player.join(round)
                    ).catch((error) => {
                        round.code.reject(error);
                        throw error;
                    }),
                ),
            );
            const failure = results.find(
                (result) => result.status === 'rejected',
            );

            if (failure !== undefined && isRunning()) {
                if (failure.reason instanceof FatalError) {
                    throw failure.reason;
                }

                console.warn(
                    `room ${table + 1}: ${failure.reason.message} A new room follows.`,
                );
                await sleep(10000);
            }
        }
    } catch (error) {
        if (error instanceof FatalError) {
            stop(error.message);
        } else if (isRunning()) {
            console.warn(`room ${table + 1} stopped: ${error.message}`);
        }
    } finally {
        players.forEach((player) => player.socket.close());
    }
}

// ---- The run ----

const reverb = await findReverb();

console.log(
    `Load test on ${origin}: ${options.rooms} rooms of ${options.players}, ramp ${options.ramp} s, ` +
        `${options.duration} s in all, think ${options.thinkMin}-${options.thinkMax} s.`,
);
console.log(
    reverb === null
        ? 'No socket server found: the players ask every 5 s, as the client does without a socket.'
        : `Socket server ${reverb.scheme === 'https' ? 'wss' : 'ws'}://${reverb.host}:${reverb.port}.`,
);

process.on('SIGINT', () => stop('interrupted'));
const deadline = setTimeout(
    () => stop('duration reached'),
    options.duration * 1000,
);
const progress = setInterval(progressLine, 30000);
const watchdog = setInterval(() => {
    if (
        metrics.requests >= 50 &&
        metrics.errors / metrics.requests > ERROR_RATE_LIMIT
    ) {
        stop(`error rate above ${ERROR_RATE_LIMIT * 100} %`);
    }
}, 1000);

const tables = [];

for (let table = 0; table < options.rooms && isRunning(); table++) {
    tables.push(runTable(table, reverb));
    await sleep((options.ramp * 1000) / options.rooms);
}

await Promise.all(tables);
stop('every room stopped');
[deadline, progress, watchdog].forEach(clearTimeout);
progressLine();

const result = summary();

writeFileSync(options.out, `${JSON.stringify(result, null, 4)}\n`);
console.log(`Stopped: ${stopReason}. Summary in ${options.out}`);
process.exitCode = stopReason === 'duration reached' ? 0 : 1;
