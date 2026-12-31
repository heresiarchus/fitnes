// The account (Supabase): signing in through the browser, keeping the session in the system's
// password store and reading this week's rows. The widget only reads, it never writes.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Secret from 'gi://Secret';
import Soup from 'gi://Soup?version=3.0';

import {SUPABASE_KEY, SUPABASE_URL} from './shared.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');
Gio._promisify(Secret, 'password_store', 'password_store_finish');
Gio._promisify(Secret, 'password_lookup', 'password_lookup_finish');
Gio._promisify(Secret, 'password_clear', 'password_clear_finish');

// Another server only for checks.
const SERVER = GLib.getenv('FITNES_SERVER') ?? SUPABASE_URL;
export const SITE = 'https://heresiarchus.github.io/fitnes/';

const SCHEMA = new Secret.Schema('io.github.heresiarchus.fitnes', Secret.SchemaFlags.NONE, {account: Secret.SchemaAttributeType.STRING});
const WHO = {account: 'main'};

export class SignedOut extends Error {}

const text = bytes => new TextDecoder().decode(bytes);
const base64url = bytes => GLib.base64_encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export class Account {
    #http = new Soup.Session({timeout: 20});
    #session = null;
    #renewing = null;

    async #call(method, path, body, token) {
        const message = Soup.Message.new(method, SERVER + path);
        message.request_headers.append('apikey', SUPABASE_KEY);
        if (token) message.request_headers.append('Authorization', `Bearer ${token}`);
        if (body) message.set_request_body_from_bytes('application/json', new GLib.Bytes(new TextEncoder().encode(JSON.stringify(body))));
        const bytes = await this.#http.send_and_read_async(message, GLib.PRIORITY_DEFAULT, null);
        const raw = text(bytes.get_data() ?? new Uint8Array());
        let json = null;
        try { json = raw ? JSON.parse(raw) : null; } catch { /* not ours: the status says enough */ }
        return {status: message.get_status(), json};
    }

    async #keep(answer) {
        this.#session = {access: answer.access_token, refresh: answer.refresh_token, until: Date.now() + answer.expires_in * 1000};
        await Secret.password_store(SCHEMA, WHO, Secret.COLLECTION_DEFAULT, 'Fitnes', JSON.stringify(this.#session), null);
    }

    /** A token that still works; SignedOut when a new sign-in is needed. */
    async #token(renew = false) {
        this.#session ??= JSON.parse(await Secret.password_lookup(SCHEMA, WHO, null) ?? 'null');
        if (!this.#session) throw new SignedOut();
        if (!renew && this.#session.until > Date.now() + 60_000) return this.#session.access;
        // A session may be renewed only once, so those who ask at the same time wait for one answer.
        return this.#renewing ??= this.#renew().finally(() => { this.#renewing = null; });
    }

    async #renew() {
        const {status, json} = await this.#call('POST', '/auth/v1/token?grant_type=refresh_token', {refresh_token: this.#session.refresh});
        if (status === 200) { await this.#keep(json); return this.#session.access; }
        // Refused for good; anything else (no network, a busy server) is worth another try later.
        if (status >= 400 && status < 500 && status !== 429) { await this.signOut(); throw new SignedOut(); }
        throw new Error(`HTTP ${status}`);
    }

    async #get(path) {
        let {status, json} = await this.#call('GET', path, null, await this.#token());
        if (status === 401) ({status, json} = await this.#call('GET', path, null, await this.#token(true)));
        if (status !== 200) throw new Error(`HTTP ${status}`);
        return json;
    }

    /** The settings and the days from `since` on; of the diary only its dates, never what is written there. */
    async rows(since) {
        const rows = await this.#get(`/rest/v1/records?select=kind,id,data&or=(kind.eq.settings,and(kind.eq.day,id.gte.${since}))`);
        const diary = await this.#get(`/rest/v1/records?select=date:data->>date,deleted:data->>deleted&kind=eq.item&data->>kind=eq.diary&data->>date=gte.${since}`);
        return [...rows, ...diary.filter(d => d.deleted !== 'true').map(d => ({kind: 'diary', id: d.date, data: {}}))];
    }

    async signedIn() { return !!await Secret.password_lookup(SCHEMA, WHO, null); }

    async signOut() {
        this.#session = null;
        await Secret.password_clear(SCHEMA, WHO, null);
    }

    /** Forgets what is held in memory: the session was changed by the other window. */
    reload() { this.#session = null; }

    /**
     * Signs in through the browser. The site sends the one-time code back to a port that only this
     * computer sees, and the code is worth nothing without the secret kept here (PKCE).
     * @param {{email?: string, open: (url: string) => void, page: string, cancel: Gio.Cancellable}} o
     */
    async signIn({email, open, page, cancel}) {
        const secret = base64url(GLib.uuid_string_random().split('').map(c => c.charCodeAt(0)).concat(GLib.uuid_string_random().split('').map(c => c.charCodeAt(0))));
        const sum = new GLib.Checksum(GLib.ChecksumType.SHA256);
        sum.update(new TextEncoder().encode(secret));
        const challenge = base64url(Uint8Array.from(sum.get_string().match(/../g), h => parseInt(h, 16)));
        const server = new Soup.Server();
        server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
        const back = `${SITE}?desktop=${server.get_uris()[0].get_port()}`;
        try {
            const code = new Promise((ok, no) => {
                cancel.connect(() => no(new Error('cancelled')));
                server.add_handler('/', (_s, message, _path, query) => {
                    if (query?.error_description) no(new Error(query.error_description));
                    if (!query?.code) { message.set_status(404, null); return; }
                    message.set_status(200, null);
                    message.set_response('text/html; charset=utf-8', Soup.MemoryUse.COPY, new TextEncoder().encode(page));
                    ok(query.code);
                });
            });
            if (email) {
                const {status, json} = await this.#call('POST', `/auth/v1/otp?redirect_to=${encodeURIComponent(back)}`, {email, create_user: false, code_challenge: challenge, code_challenge_method: 's256'});
                if (status !== 200) throw new Error(json?.msg ?? json?.message ?? `HTTP ${status}`);
            } else {
                open(`${SERVER}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}&code_challenge=${challenge}&code_challenge_method=s256`);
            }
            const {status, json} = await this.#call('POST', '/auth/v1/token?grant_type=pkce', {auth_code: await code, code_verifier: secret});
            if (status !== 200) throw new Error(json?.msg ?? json?.message ?? `HTTP ${status}`);
            await this.#keep(json);
        } finally {
            // After the browser has got its answer.
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => { server.disconnect(); return GLib.SOURCE_REMOVE; });
        }
    }
}
