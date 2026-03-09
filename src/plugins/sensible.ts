import fp from "fastify-plugin";
import sensible, { FastifySensibleOptions } from "@fastify/sensible";

/**
 * Adds helpers like `reply.notFound()`, `reply.badRequest()`, etc.
 * @see https://github.com/fastify/fastify-sensible
 */
export default fp<FastifySensibleOptions>(async (fastify) => {
  fastify.register(sensible);
});
