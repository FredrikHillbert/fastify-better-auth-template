# fastify-better-auth-template

A production-ready [Fastify](https://fastify.dev) + [Better Auth](https://better-auth.com) + [Prisma](https://prisma.io) starter.

Works out of the box with **web clients**, **React Native (Expo)**, and any native mobile app — no fiddling with CORS, OAuth state corruption, or session bridging required.

---

## Stack

| Layer | Library |
|---|---|
| HTTP server | Fastify 5 |
| Auth | Better Auth 1.x |
| ORM | Prisma 7 (pg adapter) |
| Database | PostgreSQL |
| Language | TypeScript |

---

## Getting started

### 1. Use this template

Click the **Use this template** button on GitHub, then clone your new repo.

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

```bash
cp .env.example .env
```

Edit `.env` and set at minimum:

- `DATABASE_URL` — your Postgres connection string
- `BETTER_AUTH_SECRET` — a random 32-byte secret:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

### 4. Start the database

```bash
docker compose up -d
```

### 5. Apply the schema

```bash
npm run db:push        # fast, no migration history (good for early dev)
# or
npm run db:migrate     # creates a migration file (recommended for teams)
```

### 6. Start the dev server

```bash
npm run dev
```

The server starts on `http://localhost:3001`. Your local IP is also logged on startup, so physical devices on your network can connect.

---

## Project structure

```
src/
├── app.ts                  # Entry point — CORS, auth bridge, route registration
├── lib/
│   ├── auth.ts             # Better Auth config (baseURL, plugins, email, social)
│   ├── prisma.ts           # Prisma client (pg driver)
│   └── email.ts            # Email utility — swap in your provider here
├── plugins/
│   ├── auth-hooks.ts       # fastify.authenticate decorator
│   ├── sensible.ts         # Fastify Sensible (reply helpers)
│   └── network.ts          # Logs reachable IP on startup
└── routes/
    ├── root.ts             # GET /  → health check
    └── me.ts               # GET /api/me  → protected example route
prisma/
└── schema.prisma           # Better Auth tables (User, Session, Account, Verification)
docker-compose.yml          # Postgres only
.env.example
```

---

## How to protect a route

Use `fastify.authenticate` as a `preHandler`:

```typescript
fastify.get(
  "/api/something",
  { preHandler: [fastify.authenticate] },
  async (request, reply) => {
    // request.user and request.session are fully typed
    return { userId: request.user!.id };
  }
);
```

Or protect all routes in a plugin at once:

```typescript
fastify.addHook("preHandler", fastify.authenticate);
```

---

## Adding routes

Create a file in `src/routes/`, then register it in `src/app.ts`:

```typescript
// src/routes/posts.ts
import { FastifyPluginAsync } from "fastify";

const postsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req) => {
    return { posts: [] };
  });
};

export default postsRoute;
```

```typescript
// src/app.ts — add near the bottom
import postsRoute from "./routes/posts";
// ...
fastify.register(postsRoute, { prefix: "/api/posts" });
```

---

## Connecting from a React Native / Expo app

Better Auth has a first-class Expo integration via `@better-auth/expo`.

```bash
# In your Expo project
npm install better-auth @better-auth/expo
```

```typescript
// auth-client.ts (Expo side)
import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";

export const authClient = createAuthClient({
  baseURL: "http://YOUR_LOCAL_IP:3001",  // use the IP logged on server startup
  plugins: [expoClient()],
});
```

The template handles three things that normally trip people up:

- **No Origin header** — native apps don't send one. The CORS handler allows these requests instead of returning 403.
- **Bearer token auth** — the `bearer()` plugin lets the Expo client pass a session token in the `Authorization` header instead of a cookie.
- **Auto IP detection** — the server's `BETTER_AUTH_URL` automatically picks up your machine's LAN IP so callbacks and email links work on physical devices without you hardcoding anything.

---

## Design decisions (and why)

### Why not `@fastify/formbody`?

Better Auth's OAuth flow stores state in the URL as base64, which contains `+` characters. `@fastify/formbody` decodes `+` as a space when it parses the body into an object. When the body is re-serialized to forward to Better Auth, the state parameter is corrupted and OAuth fails with a `state mismatch` error.

The template registers a custom content-type parser that reads `application/x-www-form-urlencoded` as a raw string and passes it through byte-for-byte. Better Auth parses it itself.

### Why is CORS configured with a function instead of an array?

```typescript
origin: (origin, cb) => {
  if (!origin) return cb(null, true);  // native apps
  if (isDev) return cb(null, true);    // dev convenience
  cb(null, origin === process.env.CLIENT_ORIGIN);
},
```

Native apps (Expo, React Native, iOS, Android) do not send an `Origin` header. A static allowlist would block every native request because `undefined` is never in the list. The function lets you handle the `!origin` case explicitly.

### Why a manual Fetch bridge instead of a Fastify plugin?

Better Auth ships as a framework-agnostic handler built on the Web Fetch API (`Request`/`Response`). It does not have a native Fastify adapter. The bridge in `app.ts` translates a Fastify request into a `new Request(...)`, calls `auth.handler()`, then maps the response back. This is the [officially recommended pattern](https://www.better-auth.com/docs/integrations/fastify).

### Why `fromNodeHeaders` in `auth-hooks.ts`?

Node.js header values can be strings **or** string arrays, are always lowercase, etc. `fromNodeHeaders` from `better-auth/node` normalises them into a proper `Headers` object. Without it, cookies and the `Authorization` header are sometimes silently dropped, causing sessions to not resolve.

---

## Email

Emails are logged to the console in development. In production, swap in your provider in `src/lib/email.ts`. The file has a ready-made example for [Resend](https://resend.com).

---

## Social providers

Google and Apple sign-in are in `src/lib/auth.ts` as commented-out blocks. Uncomment the provider you want and add the credentials to your `.env`.

### Known issue: Apple Sign In does not return the user's name

Apple only sends the user's name on the **very first** authorization (when the user taps "Allow" for the first time). Better Auth currently does not capture and persist it at that moment, so `user.name` will be `null` or empty for Apple sign-ins.

This is a known bug in Better Auth — follow [better-auth/better-auth#7523](https://github.com/better-auth/better-auth/issues/7523) for updates. As a workaround, you can prompt users to enter their name after sign-up if `user.name` is empty.

---

## Deployment

1. Set `NODE_ENV=production` in your hosting environment.
2. Set `BETTER_AUTH_URL` to your API's public URL (e.g. `https://api.yourdomain.com`).
3. Set `CLIENT_ORIGIN` to your web frontend's URL.
4. Set `BETTER_AUTH_SECRET` to a strong random secret.
5. Run `npm run db:migrate` against your production database before deploying.
6. Start with `npm run start:prod`.

---

## License

MIT
