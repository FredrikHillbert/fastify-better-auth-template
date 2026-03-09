import fp from "fastify-plugin";
import { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import type { Session, User } from "better-auth";
import { auth } from "../lib/auth";
import { fromNodeHeaders } from "better-auth/node";

// ── Type augmentation ──────────────────────────────────────────────────────────
// Adds `fastify.authenticate` and typed `request.user` / `request.session`
// to every route without re-importing anything.

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (
      request: FastifyRequest,
      reply: FastifyReply,
    ) => Promise<void>;
  }

  interface FastifyRequest {
    user?: User;
    session?: Session;
  }
}

// ── Plugin ─────────────────────────────────────────────────────────────────────
const authPlugin: FastifyPluginAsync = fp(async (fastify) => {
  fastify.decorate(
    "authenticate",
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        // fromNodeHeaders normalises Node.js header arrays/casings into the
        // Web-standard Headers format that Better Auth expects. This also
        // handles cookies and the Bearer Authorization header correctly.
        const headers = fromNodeHeaders(request.headers as any);

        const session = await auth.api.getSession({ headers });

        if (!session?.user) {
          return reply.code(401).send({ error: "Unauthorized" });
        }

        request.user = session.user;
        request.session = session.session;
      } catch (err) {
        fastify.log.error(err);
        return reply.code(500).send({ error: "Authentication error" });
      }
    },
  );
});

export default authPlugin;
