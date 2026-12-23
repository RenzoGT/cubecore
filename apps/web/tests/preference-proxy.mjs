/* A loopback proxy that decides when a preference save and its Set-Cookie
   headers reach the browser. Route interception cannot show that order. */
import { Buffer } from "node:buffer";
import { createServer, request } from "node:http";
import { setTimeout } from "node:timers/promises";

const collect = async (stream) => {
  const parts = [];
  for await (const part of stream) parts.push(part);
  return Buffer.concat(parts);
};

const soon = (promise) =>
  Promise.race([
    promise,
    setTimeout(10_000, undefined, { ref: false }).then(() => {
      throw new Error("The planned preference save did not happen");
    }),
  ]);

export async function preferenceProxy(target) {
  const queue = [];
  const server = createServer(async (req, res) => {
    const save = req.headers["next-action"] ? queue.shift() : undefined;
    const body = await collect(req);
    save?.arrived.resolve();
    if (save?.hold === "request") await save.released.promise;
    if (save?.status) return void res.writeHead(save.status).end();
    const upstream = request(
      target + req.url,
      { method: req.method, headers: req.headers },
      async (reply) => {
        const content = await collect(reply);
        save?.answered.resolve(reply.headers["set-cookie"] ?? []);
        if (save?.hold === "response") await save.released.promise;
        const headers = { ...reply.headers };
        delete headers["transfer-encoding"];
        res.writeHead(reply.statusCode, headers).end(content);
      },
    );
    upstream.on("error", () => res.destroy());
    upstream.end(body);
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: "http://127.0.0.1:" + server.address().port,
    /** Plans the next preference save. Unplanned saves pass through. */
    next({ hold, status } = {}) {
      const save = {
        hold,
        status,
        arrived: Promise.withResolvers(),
        answered: Promise.withResolvers(),
        released: Promise.withResolvers(),
      };
      queue.push(save);
      return {
        arrived: () => soon(save.arrived.promise),
        answered: () => soon(save.answered.promise),
        release: save.released.resolve,
      };
    },
    /** Forgets plans that a failed case left behind. */
    clear() {
      queue.length = 0;
    },
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
