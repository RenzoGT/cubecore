// One origin in front of several builds of the app, as a deployment has. The
// mixed-version scenarios load a page from an old build and then switch to the
// new one while that page stays open.
//
//   node deploy-proxy.mjs <port> <control port> <name>=<origin> [...]
//
// The first build is served at the start. POST /<name> to the control port
// switches. Loopback only.
import { createServer, request } from "node:http";
import process from "node:process";

const [port, control, ...builds] = process.argv.slice(2);
const origins = new Map(builds.map((entry) => entry.split("=")));
let current = origins.values().next().value;

createServer((incoming, outgoing) => {
  const { hostname, port } = new URL(current);
  const forward = request(
    {
      host: hostname,
      port,
      path: incoming.url,
      method: incoming.method,
      headers: incoming.headers,
    },
    (reply) => {
      outgoing.writeHead(reply.statusCode, reply.rawHeaders);
      reply.pipe(outgoing);
    },
  );
  forward.on("error", () => outgoing.destroy());
  incoming.on("aborted", () => forward.destroy());
  incoming.pipe(forward);
}).listen(Number(port), "localhost");

createServer((incoming, outgoing) => {
  const next = origins.get(incoming.url.slice(1));
  if (incoming.method === "POST" && next) current = next;
  outgoing.writeHead(next ? 204 : 404).end();
}).listen(Number(control), "127.0.0.1");
