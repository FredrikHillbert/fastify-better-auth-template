import { FastifyPluginAsync } from "fastify";

/**
 * GET /api/me — example of a protected route.
 *
 * `fastify.authenticate` is a pre-handler that calls Better Auth's
 * `getSession()` and attaches `request.user` + `request.session`.
 * If no valid session exists it replies 401 automatically.
 *
 * Usage pattern — apply it to individual routes:
 *
 *   { preHandler: [fastify.authenticate] }
 *
 * Or apply it to all routes in a plugin with:
 *
 *   fastify.addHook("preHandler", fastify.authenticate);
 */
const meRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    "/api/me",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      return reply.send({ user: request.user });
    },
  );
};

export default meRoute;
