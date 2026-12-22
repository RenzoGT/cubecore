import { randomBytes, timingSafeEqual } from "node:crypto";
import { request } from "node:http";
import { pipeline } from "node:stream";

export const loopback = "127.0.0.1";
export const secret = () => randomBytes(24).toString("hex");
export const publicOrigin = (port) => `http://localhost:${port}`;

export function listen(server, port = 0) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host: loopback, port, exclusive: true }, () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
}

export function validRequest(req, origin) {
  const method = req.method;
  const supplied = req.headers.origin;
  return (
    req.headers.host === new URL(origin).host &&
    req.url.startsWith("/") &&
    !req.url.startsWith("//") &&
    !req.url.includes("\\") &&
    (supplied === origin ||
      (supplied === undefined && (method === "GET" || method === "HEAD"))) &&
    req.headers["sec-fetch-site"] !== "cross-site"
  );
}

export function privateRequest(req, origin, token) {
  const actual = Buffer.from(req.headers.authorization ?? "");
  const expected = Buffer.from("Bearer " + token);
  return (
    req.headers.host === new URL(origin).host &&
    req.headers.origin === undefined &&
    req.headers["sec-fetch-site"] === undefined &&
    actual.length === expected.length &&
    timingSafeEqual(actual, expected)
  );
}

export function reply(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
  });
  res.end(body);
}

export const json = (res, status, body) =>
  reply(res, status, JSON.stringify(body), "application/json");

export function proxy(req, res, port) {
  const headers = { ...req.headers };
  for (const name of Object.keys(headers)) {
    if (
      name === "forwarded" ||
      name.startsWith("x-forwarded-") ||
      [
        "authorization",
        "connection",
        "proxy-connection",
        "upgrade",
        "transfer-encoding",
      ].includes(name)
    ) {
      delete headers[name];
    }
  }
  const upstream = request(
    { hostname: loopback, port, method: req.method, path: req.url, headers },
    (up) => {
      res.writeHead(up.statusCode, {
        ...up.headers,
        "X-Frame-Options": "DENY",
      });
      pipeline(up, res, () => {});
    },
  );
  upstream.setTimeout(30_000, () => upstream.destroy());
  upstream.on("error", () => {
    if (!res.headersSent) reply(res, 503, "Prévia indisponível.");
    else res.destroy();
  });
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
}

export async function formChoice(req) {
  if (req.headers["content-type"] !== "application/x-www-form-urlencoded")
    return null;
  let body = "";
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    body += chunk;
    if (body.length > 64) return null;
  }
  return /^account=[ab]$/u.test(body) ? body.at(-1) : null;
}

export function fetchLocal(url, options = {}) {
  return fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  });
}

export function fixtureIdentity(api, control, key, origin) {
  const run = secret().slice(0, 14);
  const inProgress = new Set();
  const controlCall = async (path, data) => {
    const response = await fetchLocal(control + path, {
      method: data ? "POST" : "GET",
      headers: { "X-Preview-Control": key, "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (!response.ok) throw new Error("Fixture control was unavailable.");
    return response.json();
  };
  const apiCall = (path, data, cookies) =>
    fetchLocal(api + path, {
      method: "POST",
      headers: {
        Origin: origin,
        "X-CubeCore-CSRF": "1",
        "Content-Type": "application/json",
        Cookie: cookies,
      },
      body: JSON.stringify(data),
    });
  return async (account, incoming) => {
    if (inProgress.has(account)) return { status: 409 };
    inProgress.add(account);
    try {
      const current = await apiCall(
        "/graphql",
        { query: "query { me { id } }" },
        incoming ?? "",
      );
      if ((await current.json()).data?.me?.id) return { status: 409 };
      // BE2 handles are limited to 20 characters.
      const handle = `p_${account}_${run}`;
      const email = handle + "@example.test";
      let cookies = "";
      let sessionCookies = [];
      async function step(path, data) {
        const response = await apiCall("/auth/" + path, data, cookies);
        const body = await response.json();
        if (!response.ok || !body.data?.step)
          throw new Error("Fixture sign-in failed.");
        const received = response.headers.getSetCookie();
        const binding = received.find((value) =>
          value.startsWith("__Host-cubecore_login="),
        );
        if (binding) cookies = binding.split(";", 1)[0];
        if (body.data.step === "SIGNED_IN") sessionCookies = received;
        return body.data;
      }
      const { proof } = await controlCall("/proof", {
        subject: handle,
        email,
        provider: "google",
      });
      await step("login/start", { returnTo: "/training" });
      let result = await step("login/exchange", { method: "GOOGLE", proof });
      if (result.step === "VERIFY_EMAIL") {
        const { Code } = await controlCall(
          "/mail?to=" + encodeURIComponent(email),
        );
        result = await step("signup/verify", {
          challengeId: result.challenge.id,
          code: Code,
        });
      }
      if (result.step === "CHOOSE_HANDLE") {
        result = await step("signup/complete", {
          handle,
          displayName: `Prévia ${account.toUpperCase()}`,
          ageConfirmed: true,
        });
      }
      if (result.step !== "SIGNED_IN" || !sessionCookies.length)
        throw new Error("Fixture sign-in incomplete.");
      return { status: 303, cookies: sessionCookies };
    } finally {
      inProgress.delete(account);
    }
  };
}
