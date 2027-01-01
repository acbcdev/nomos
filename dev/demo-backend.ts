import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Connect, Plugin, PreviewServer, ViteDevServer } from "vite";
import { PGlite, types, type Transaction } from "@electric-sql/pglite";
import { demoCode, demoEmail, seed } from "./demo-seed.ts";

/**
 * A throwaway Supabase for `pnpm dev:demo`: the real migration on an in-memory Postgres, behind the
 * few PostgREST, Auth and Storage routes the app calls. Restarting it starts over.
 * It is not PostgREST: check filters, paging limits and sessions with the `verify` skill.
 */

const migration = new URL("../supabase/migrations/00_initial.sql", import.meta.url);

// What Supabase brings and the migration expects to find.
const platform = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique,
    encrypted_password text default '', email_confirmed_at timestamptz default now());
  create table auth.sessions (id uuid primary key, user_id uuid references auth.users);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
  create table storage.objects (bucket_id text, name text, body text, type text, primary key (bucket_id, name));
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, storage, public to anon, authenticated;
  grant select, insert, update on storage.objects to authenticated;
`;

type Claims = { sub: string; email: string; session_id: string; exp: number };
type Reply = { status: number; body?: unknown; type?: string };
type Failure = { code?: string; message?: string };

const secret = randomUUID();
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (text: string) => createHmac("sha256", secret).update(text).digest("base64url");

function token(claims: Claims) {
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    ...claims,
    role: "authenticated",
    aud: "authenticated",
    amr: [{ method: "otp" }],
  })}`;
  return `${unsigned}.${sign(unsigned)}`;
}

function claimsOf(request: IncomingMessage): Claims | null {
  const [head, body, signature] = (request.headers.authorization ?? "").slice(7).split(".");
  if (!signature || sign(`${head}.${body}`) !== signature) return null;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as Claims;
  return claims.exp * 1000 > Date.now() ? claims : null;
}

/** The status PostgREST gives each Postgres error; the outbox tells a rejection from a failure by it. */
function statusOf(code = "") {
  if (code === "42501") return 403;
  if (code === "23505" || code === "23503") return 409;
  if (code === "42P01" || code === "42883") return 404;
  if (code === "P0001" || /^2[23]/.test(code)) return 400;
  return 500;
}

const identifier = (name: string) => `"${name.replaceAll('"', '""')}"`;

export class DemoBackend {
  private db: PGlite;

  private constructor(db: PGlite) {
    this.db = db;
  }

  static async start() {
    // Money and quantities travel as JSON numbers, as PostgREST sends them.
    const db = await PGlite.create({
      // Like PostgREST: plain numbers, and calendar dates as text.
      parsers: { [types.INT8]: Number, [types.NUMERIC]: Number, [types.DATE]: String },
    });
    await db.exec(platform);
    await db.exec(readFileSync(migration, "utf8"));
    const backend = new DemoBackend(db);
    await seed(backend);
    return backend;
  }

  async user(email: string) {
    const { rows } = await this.db.query<{ id: string }>(
      `insert into auth.users (email) values ($1)
       on conflict (email) do update set email = excluded.email returning id`,
      [email.trim().toLowerCase()],
    );
    return rows[0].id;
  }

  /** Runs as the signed-in member, so row security and grants apply as in production. */
  as<Result>(claims: Pick<Claims, "sub"> | null, task: (tx: Transaction) => Promise<Result>) {
    return this.db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        claims ? JSON.stringify({ ...claims, amr: [{ method: "otp" }] }) : "",
      ]);
      await tx.exec(`set local role ${claims ? "authenticated" : "anon"}`);
      return task(tx);
    });
  }

  async rpc(claims: Pick<Claims, "sub"> | null, name: string, args: Record<string, unknown>) {
    const keys = Object.keys(args);
    const list = keys.map((key, index) => `${identifier(key)} => $${index + 1}`).join(", ");
    const { rows } = await this.as(claims, (tx) =>
      tx.query<{ result: unknown }>(
        `select public.${identifier(name)}(${list}) as result`,
        Object.values(args),
      ),
    );
    return rows[0]?.result || null;
  }

  private async select(claims: Claims | null, table: string, query: URLSearchParams) {
    const where: string[] = [];
    const values: string[] = [];
    for (const [key, value] of query) {
      if (["select", "order", "offset", "limit"].includes(key)) continue;
      const [operator, ...rest] = value.split(".");
      if (operator !== "eq") throw { code: "P0001", message: `Filtro sin soporte: ${value}` };
      values.push(rest.join("."));
      where.push(`${identifier(key)}::text = $${values.length}`);
    }
    const columns = query.get("select") ?? "*";
    const order = query.get("order");
    const { rows } = await this.as(claims, (tx) =>
      tx.query(
        `select ${columns === "*" ? "*" : columns.split(",").map(identifier).join(", ")}
         from public.${identifier(table)}
         ${where.length ? `where ${where.join(" and ")}` : ""}
         ${
           order
             ? `order by ${order
                 .split(",")
                 .map((part) => identifier(part.split(".")[0]))
                 .join(", ")}`
             : ""
         }
         limit ${Math.min(Number(query.get("limit") ?? 1000), 1000)} offset ${Number(query.get("offset") ?? 0)}`,
        values,
      ),
    );
    return rows;
  }

  private async session(email: string, userId?: string) {
    const id = userId ?? (await this.user(email));
    const session = randomUUID();
    await this.db.query("insert into auth.sessions (id, user_id) values ($1, $2)", [session, id]);
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    return {
      access_token: token({ sub: id, email, session_id: session, exp }),
      refresh_token: Buffer.from(email).toString("base64url"),
      token_type: "bearer",
      expires_in: 86_400,
      expires_at: exp,
      user: account(id, email),
    };
  }

  async handle(method: string, url: URL, request: IncomingMessage, raw: Buffer): Promise<Reply> {
    const claims = claimsOf(request);
    const json = () => (raw.length ? JSON.parse(raw.toString()) : {}) as Record<string, string>;
    const [, area, , ...path] = url.pathname.split("/");
    try {
      if (area === "auth") {
        if (path[0] === "otp") return { status: 200, body: {} };
        if (path[0] === "logout") return { status: 204 };
        if (path[0] === "user")
          return claims
            ? { status: 200, body: account(claims.sub, claims.email) }
            : { status: 401, body: { message: "Sesión vencida" } };
        if (path[0] === "verify") {
          const { email, token: code } = json();
          return code === demoCode
            ? { status: 200, body: await this.session(email) }
            : { status: 403, body: { code: "otp_expired", message: "Ese código no coincide." } };
        }
        if (path[0] === "token") {
          const email = Buffer.from(json().refresh_token ?? "", "base64url").toString();
          return { status: 200, body: await this.session(email) };
        }
      }
      if (area === "rest" && path[0] === "rpc" && method === "POST") {
        const result = await this.rpc(claims, path[1], json());
        return result === null ? { status: 204 } : { status: 200, body: result };
      }
      if (area === "rest" && method === "GET")
        return { status: 200, body: await this.select(claims, path[0], url.searchParams) };
      if (area === "storage") return await this.file(claims, method, path, request, raw);
    } catch (cause) {
      const { code, message } = cause as Failure;
      return { status: statusOf(code), body: { code, message } };
    }
    return { status: 404, body: { message: `Sin soporte en la demo: ${method} ${url.pathname}` } };
  }

  private async file(
    claims: Claims | null,
    method: string,
    path: string[],
    request: IncomingMessage,
    raw: Buffer,
  ): Promise<Reply> {
    const [bucket, ...rest] = path.slice(1).filter((part) => part !== "authenticated");
    const name = rest.map(decodeURIComponent).join("/");
    if (method === "GET") {
      const { rows } = await this.as(claims, (tx) =>
        tx.query<{ body: string; type: string }>(
          "select body, type from storage.objects where bucket_id = $1 and name = $2",
          [bucket, name],
        ),
      );
      return rows[0]
        ? { status: 200, body: Buffer.from(rows[0].body, "base64"), type: rows[0].type }
        : { status: 400, body: { message: "Object not found" } };
    }
    // The browser sends files as a form; let the platform read it.
    const type = request.headers["content-type"] ?? "application/octet-stream";
    let file = new Blob([new Uint8Array(raw)], { type });
    if (type.startsWith("multipart/")) {
      const form = await new Response(file, { headers: { "content-type": type } }).formData();
      const sent = [...form.values()].find((value) => typeof value !== "string");
      if (sent) file = sent;
    }
    await this.as(claims, async (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, body, type) values ($1, $2, $3, $4)
         on conflict (bucket_id, name) do update set body = excluded.body, type = excluded.type`,
        [bucket, name, Buffer.from(await file.arrayBuffer()).toString("base64"), file.type],
      ),
    );
    return { status: 200, body: { Key: `${bucket}/${name}`, path: name } };
  }
}

const account = (id: string, email: string) => ({
  id,
  email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date(0).toISOString(),
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Serves the demo backend from Vite's own port. `DEMO_LATENCY` (ms) makes every request slower. */
export function demoBackend(): Plugin {
  const latency = Number(process.env.DEMO_LATENCY ?? 0);
  async function serve({ middlewares, config }: ViteDevServer | PreviewServer) {
    const backend = await DemoBackend.start();
    const handler: Connect.NextHandleFunction = (request, response, next) => {
      const url = new URL(request.url ?? "/", "http://demo");
      if (!/^\/(auth|rest|storage)\/v1\//.test(url.pathname)) return next();
      void respond(backend, url, request, response, latency).catch(next);
    };
    middlewares.use(handler);
    config.logger.info(
      `\n  Demo: entra con ${demoEmail} y el código ${demoCode}. Nada sale de este equipo.\n`,
    );
  }
  return { name: "nomos-demo-backend", configureServer: serve, configurePreviewServer: serve };
}

async function respond(
  backend: DemoBackend,
  url: URL,
  request: IncomingMessage,
  response: ServerResponse,
  latency: number,
) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  if (latency) await wait(latency);
  const method = request.method ?? "GET";
  const { status, body, type } = await backend.handle(method, url, request, Buffer.concat(chunks));
  response.statusCode = status;
  response.setHeader("content-type", type ?? "application/json");
  response.end(
    Buffer.isBuffer(body) ? body : body === undefined ? undefined : JSON.stringify(body),
  );
}
