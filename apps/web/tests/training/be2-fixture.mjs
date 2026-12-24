/* Isolated BE2 identity peer and production server, shared by browser suites. */
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  encodeBytes,
  signProof,
  thumbprint,
} from "../../features/training/be2-grant.ts";

export const web = fileURLToPath(new URL("../..", import.meta.url));

export async function nextServer(
  // eslint-disable-next-line turbo/no-undeclared-env-vars -- Standalone test runner.
  port = Number(process.env.CUBECORE_TEST_WEB_PORT ?? 0),
) {
  const listener = createServer();
  await new Promise((done, reject) => {
    listener.once("error", reject);
    listener.listen(port, "127.0.0.1", done);
  });
  port = listener.address().port;
  await new Promise((done) => listener.close(done));
  const url = "http://127.0.0.1:" + port;
  const entry = createRequire(join(web, "package.json")).resolve(
    "next/dist/bin/next",
  );
  const child = spawn(
    process.execPath,
    [entry, "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { cwd: web, windowsHide: true },
  );
  let output = "";
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  for (let index = 0; index < 80; index++) {
    if (
      await fetch(url + "/training", {
        signal: AbortSignal.timeout(1000),
      }).then(
        (reply) => reply.ok,
        () => false,
      )
    )
      return { url, close: () => child.kill() };
    if (child.exitCode !== null) break;
    await setTimeout(100);
  }
  child.kill();
  throw new Error(output || "Next did not start");
}

export const memberA = "10000000-0000-4000-8000-000000000001";
export const memberB = "10000000-0000-4000-8000-000000000002";
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const deny = { errors: [{ extensions: { code: "UNAUTHENTICATED" } }] };

export async function identityFixture(context, origin, signingKey) {
  const pair =
    signingKey ??
    (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    ));
  const { x, y } = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const kid = "isolated-be2-browser";
  let member = memberA;
  let access = false;
  let renewals = 0;
  let logouts = 0;
  const pulls = [];
  const installations = new Map();
  await context.route(
    (url) =>
      url.origin === origin &&
      (url.pathname === "/graphql" || url.pathname.startsWith("/auth/")),
    async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() === "POST")
        assert.equal(req.headers()["x-cubecore-csrf"], "1");
      const answer = (status, json) =>
        route.fulfill({
          status,
          json,
          headers: { "Cache-Control": "no-store" },
        });
      switch (path) {
        case "/graphql": {
          const { query } = req.postDataJSON();
          assert.equal(query.startsWith("mutation SyncTraining"), false);
          if (query.startsWith("query TrainingChanges")) {
            if (!access) return answer(401, deny);
            pulls.push(member);
            return answer(200, {
              data: {
                trainingChanges: {
                  changes: [],
                  nextCursor: null,
                  hasMore: false,
                },
              },
            });
          }
          return access
            ? answer(200, {
                data: {
                  me: {
                    id: member,
                    handle: member === memberA ? "ada" : "bea",
                    displayName: "Synthetic member",
                    createdAt: "2026-12-19T12:00:00Z",
                  },
                },
              })
            : answer(401, deny);
        }
        case "/auth/refresh":
          if (!member) return answer(401, deny);
          renewals++;
          await setTimeout(150);
          access = true;
          return answer(200, {
            data: {
              session: {
                accessExpiresAt: new Date(Date.now() + 900_000).toISOString(),
              },
            },
          });
        case "/auth/offline/keys":
          return answer(200, {
            keys: [
              { kty: "EC", crv: "P-256", x, y, kid, alg: "ES256", use: "sig" },
            ],
          });
        case "/auth/offline/nonce":
          return answer(200, {
            data: { nonce: Buffer.alloc(32, 7).toString("base64url") },
          });
        case "/auth/offline/enroll": {
          const { installationId, publicKey, nonce, signature } =
            req.postDataJSON();
          const jkt = await thumbprint(publicKey);
          const device = await crypto.subtle.importKey(
            "jwk",
            publicKey,
            { name: "ECDSA", namedCurve: "P-256" },
            false,
            ["verify"],
          );
          const proof = Buffer.from(
            [
              "cubecore-offline-enrollment.v1",
              nonce,
              installationId,
              member,
              jkt,
            ].join("|"),
          );
          assert.equal(
            await crypto.subtle.verify(
              { name: "ECDSA", hash: "SHA-256" },
              device,
              Buffer.from(signature, "base64url"),
              proof,
            ),
            true,
          );
          const registered = installations.get(member);
          if (registered) assert.equal(installationId, registered);
          installations.set(member, installationId);
          const iat = Math.floor(Date.now() / 1000);
          const exp = iat + 86400;
          const message =
            encode({ alg: "ES256", typ: "cubecore-offline+jwt", kid }) +
            "." +
            encode({
              v: "training-v1",
              iss: "cubecore-api",
              aud: "cubecore-offline",
              scope: "training:local",
              sub: member,
              ins: installationId,
              cnf: { jkt },
              jti: crypto.randomUUID(),
              iat,
              exp,
            });
          return answer(200, {
            data: {
              grant:
                message +
                "." +
                encodeBytes(await signProof(pair.privateKey, message)),
              keyId: kid,
              expiresAt: new Date(exp * 1000).toISOString(),
            },
          });
        }
        case "/auth/logout":
          logouts++;
          member = null;
          access = false;
          return answer(200, { data: { signedOut: true } });
        default:
          return answer(503, {
            errors: [{ extensions: { code: "UNAVAILABLE" } }],
          });
      }
    },
  );

  return {
    renewals: () => renewals,
    logouts: () => logouts,
    pulls,
    switchToB: () => {
      member = memberB;
      access = true;
    },
    signInAs: (id) => {
      member = id;
      access = true;
    },
    installation: (member) => installations.get(member),
  };
}
