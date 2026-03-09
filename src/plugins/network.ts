import fp from "fastify-plugin";
import os from "node:os";
import type { FastifyInstance } from "fastify";

/**
 * Logs all non-loopback IPv4 addresses once the server is ready.
 * Handy when testing with a physical device on the same network.
 */
export default fp(async (fastify: FastifyInstance) => {
  fastify.addHook("onReady", async () => {
    const port = process.env.PORT ?? "3001";
    const nets = os.networkInterfaces();
    for (const ifaces of Object.values(nets)) {
      for (const net of ifaces ?? []) {
        if (net.family === "IPv4" && !net.internal) {
          fastify.log.info(`API reachable at: http://${net.address}:${port}`);
        }
      }
    }
  });
});
