import { join } from "node:path";
import AutoLoad, { AutoloadPluginOptions } from "@fastify/autoload";
import { FastifyPluginAsync, FastifyServerOptions } from "fastify";
import fastifyCors from "@fastify/cors";
import { auth } from "./lib/auth";
import root from "./routes/root";
import meRoute from "./routes/me";

// ─── Add your routes here ──────────────────────────────────────────────────────
// import userRoutes from "./routes/users";

const isDev = process.env.NODE_ENV !== "production";

export interface AppOptions
  extends FastifyServerOptions, Partial<AutoloadPluginOptions> {}

const options: AppOptions = {};

const app: FastifyPluginAsync<AppOptions> = async (fastify, opts) => {
  // ── 1. Raw body parser for x-www-form-urlencoded ───────────────────────────
  //
  // WHY THIS EXISTS:
  // Better Auth's OAuth flow stores state in the URL as base64, which uses '+'
  // characters. @fastify/formbody (or any form-body parser that decodes into
  // an object) will decode '+' as a space. When we re-serialize the object to
  // forward it to Better Auth, the state param is corrupted and OAuth fails.
  //
  // The fix: register our OWN content-type parser that passes the raw string
  // straight through, so Better Auth receives the body byte-for-byte.
  //
  // Do NOT register @fastify/formbody if you want OAuth to work.
  fastify.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_req, body, done) => done(null, body),
  );

  // ── 2. CORS ────────────────────────────────────────────────────────────────
  //
  // WHY THE ORIGIN FUNCTION:
  // Native (Expo / React Native) apps do not send an Origin header. If you
  // pass origin: ["https://myapp.com"] as a plain array, these requests will
  // be rejected because `undefined` is not in the list.
  //
  // The function form lets us differentiate:
  //   • No origin  →  native client, always allow
  //   • Dev env    →  allow everything (simulators, Expo Go, any IP)
  //   • Production →  match exactly against CLIENT_ORIGIN env var
  fastify.register(fastifyCors, {
    origin: (origin, cb) => {
      if (!origin) {
        // Native app — no Origin header, always allow
        return cb(null, true);
      }
      if (isDev) {
        return cb(null, true);
      }
      const allowed = process.env.CLIENT_ORIGIN ?? "";
      cb(null, origin === allowed);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    credentials: true,
    maxAge: 86400,
  });

  // ── 3. Plugins (loaded from /plugins directory) ────────────────────────────
  void fastify.register(AutoLoad, {
    dir: join(__dirname, "plugins"),
    options: opts,
  });

  // ── 4. Better Auth request bridge ─────────────────────────────────────────
  //
  // WHY THIS EXISTS:
  // Better Auth is built on the Web Fetch API (Request/Response), but Fastify
  // exposes a Node.js IncomingMessage + ServerResponse pair. We have to bridge
  // them manually.
  //
  // The steps:
  //  a. Reconstruct the full request URL (Fastify only gives us the path).
  //  b. Copy all headers into a Web-standard Headers object.
  //  c. Serialize the body back to a string (Fastify may have already parsed
  //     it into an object — for JSON we re-stringify; for form data we already
  //     have the raw string thanks to step 1 above).
  //  d. Build a `new Request(...)` and hand it to `auth.handler`.
  //  e. Copy the response status, headers, and body back onto the Fastify reply.
  fastify.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    async handler(request, reply) {
      try {
        // (a) Full URL
        const url = new URL(request.url, `http://${request.headers.host}`);

        // (b) Headers
        const headers = new Headers();
        Object.entries(request.headers).forEach(([key, value]) => {
          if (value)
            headers.append(key, Array.isArray(value) ? value[0] : value);
        });

        // (c) Body — form-url-encoded arrives as a raw string (step 1),
        //           JSON arrives as a parsed object (re-stringify it).
        let body: string | undefined;
        if (request.body != null) {
          body =
            typeof request.body === "string"
              ? request.body
              : JSON.stringify(request.body);
        }

        // (d) Build Fetch Request
        const req = new Request(url.toString(), {
          method: request.method,
          headers,
          ...(body !== undefined ? { body } : {}),
        });

        // (e) Hand off to Better Auth and forward response
        const response = await auth.handler(req);
        reply.status(response.status);
        response.headers.forEach((value, key) => reply.header(key, value));
        reply.send(response.body ? await response.text() : null);
      } catch (err) {
        fastify.log.error("Auth bridge error:", err);
        reply.status(500).send({ error: "Internal authentication error" });
      }
    },
  });

  // ── 5. Routes ──────────────────────────────────────────────────────────────
  fastify.register(root);
  fastify.register(meRoute);

  // Add your routes here, e.g.:
  // fastify.register(userRoutes, { prefix: "/api/users" });
};

export default app;
export { app, options };
