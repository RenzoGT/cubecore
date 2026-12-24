import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const go = /\b(issueSession|writeStep|setSession|clearSession|setCookie|clearCookie|http\.SetCookie|Service\.(?:Exchange|VerifySignIn|CompleteSignup|Refresh|Logout))\b|["']set-cookie["']/gi;
const web = /\/auth\/(?:login\/(?:exchange|verify)|signup\/complete|refresh|logout|federated\/finish)\b|["'`]set-cookie["'`]|\b(?:cookies\(\)|cookies|cookieStore)\s*\.\s*(?:set|delete)\s*\(|\bdocument\s*\.\s*cookie\s*=/gi;

function productionFiles(directory, extension) {
  return readdirSync(join(root, directory), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && extension.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
}

function references(path, source) {
  const isGo = path.endsWith(".go");
  const pattern = isGo ? go : web;
  const cookieStores = isGo ? [] : [...source.matchAll(/\bconst\s+(\w+)\s*=\s*await\s+cookies\(\)/g)]
    .map(([, name]) => new RegExp(`\\b${name}\\s*\\.\\s*(set|delete)\\s*\\(`, "g"));
  let owner;
  return source.split(/\r?\n/).flatMap((line) => {
    if (line.trimStart().startsWith("//")) return [];
    const declaration = /^func (?:\([^)]*\) )?(\w+)\(/.exec(line);
    if (declaration) owner = declaration[1];
    // Report symbols and owners only. Source lines may contain values we should not print.
    const markers = [
      ...[...line.matchAll(pattern)].map(([match]) => match),
      ...cookieStores.flatMap((store) => [...line.matchAll(store)].map(([, method]) => `cookie store ${method}`)),
    ];
    return markers.map((match) =>
      [path, isGo ? owner : undefined, match.toLowerCase()].filter(Boolean).join(" "),
    );
  });
}

const identity = "services/api/internal/identity";
const transport = "services/api/internal/transport/httpapi";
const features = "apps/web/features";

const inventory = [
  `${identity}/login.go Exchange issuesession`,
  `${identity}/login.go VerifySignIn issuesession`,
  `${identity}/login.go CompleteSignup issuesession`,
  `${identity}/sessions.go issueSession issuesession`,
  `${transport}/auth_routes.go writeStep writestep`,
  `${transport}/auth_routes.go writeStep setsession`,
  `${transport}/auth_routes.go writeStep clearcookie`,
  `${transport}/auth_routes.go start setcookie`,
  `${transport}/auth_routes.go exchange service.exchange`,
  `${transport}/auth_routes.go exchange writestep`,
  `${transport}/auth_routes.go verifySignIn service.verifysignin`,
  `${transport}/auth_routes.go verifySignIn writestep`,
  `${transport}/auth_routes.go verifySignup writestep`,
  `${transport}/auth_routes.go completeSignup service.completesignup`,
  `${transport}/auth_routes.go completeSignup writestep`,
  `${transport}/auth_routes.go resend writestep`,
  `${transport}/auth_routes.go refresh service.refresh`,
  `${transport}/auth_routes.go refresh clearsession`,
  `${transport}/auth_routes.go refresh setsession`,
  `${transport}/auth_routes.go logout service.logout`,
  `${transport}/auth_routes.go logout clearsession`,
  `${transport}/auth_routes.go logout clearcookie`,
  `${transport}/session.go setCookie setcookie`,
  `${transport}/session.go setCookie http.setcookie`,
  `${transport}/session.go clearCookie clearcookie`,
  `${transport}/session.go clearCookie http.setcookie`,
  `${transport}/session.go setSession setsession`,
  `${transport}/session.go setSession setcookie`,
  `${transport}/session.go setSession setcookie`,
  `${transport}/session.go clearSession clearsession`,
  `${transport}/session.go clearSession clearcookie`,
  `${transport}/session.go clearSession clearcookie`,
  `${features}/training/training-session.ts /auth/logout`,
  `${features}/web2/identity-flow.ts /auth/login/exchange`,
  `${features}/web2/identity-flow.ts /auth/login/verify`,
  `${features}/web2/identity-flow.ts /auth/logout`,
  `${features}/web2/identity-flow.ts /auth/signup/complete`,
  `${features}/web2/session.ts /auth/refresh`,
  // Theme and locale writes, reviewed separately from the session cookies.
  "apps/web/app/preferences-action.ts cookie store set",
  "apps/web/app/preferences-action.ts cookie store delete",
  "apps/web/app/preferences-action.ts cookie store delete",
  "apps/web/lib/device-preferences.ts document.cookie =",
  "apps/web/lib/device-preferences.ts document.cookie =",
];

test("session-issuer and cookie-writer references match the scoped source inventory", () => {
  const files = [
    ...["internal", "cmd"].flatMap((dir) => productionFiles(`services/api/${dir}`, /(?<!_test)\.go$/)),
    ...["app", "components", "features", "lib"].flatMap((dir) => productionFiles(`apps/web/${dir}`, /\.[jt]sx?$/)),
    ...["next.config.js", "middleware.ts", "proxy.ts"]
      .map((file) => `apps/web/${file}`)
      .filter((file) => existsSync(join(root, file))),
  ];
  const actual = files.flatMap((file) => references(file, readFileSync(join(root, file), "utf8")));
  assert.deepEqual(
    actual.sort(),
    [...inventory].sort(),
    "Review the session-issuer and cookie-writer source references before enabling a changed path",
  );
});

test("read-only viewer and cookie lookups do not count as issuer or writer references", () => {
  assert.deepEqual(
    references("session-member.ts", [
      "const jar = await cookies();",
      'const access = jar.get("__Host-cubecore_access");',
      'return fetch("/graphql", { headers: { Cookie: access.value } });',
    ].join("\n")),
    [],
  );
});

test("the source check detects an additional issuer, shared writer or direct cookie header", () => {
  assert.deepEqual(
    references("new.go", [
      "func (s Service) Callback() {",
      "  s.issueSession()",
      "  a.writeStep(w, step)",
      '  w.Header().Add("Set-Cookie", value)',
      "}",
    ].join("\n")),
    ["new.go Callback issuesession", "new.go Callback writestep", 'new.go Callback "set-cookie"'],
  );
  assert.deepEqual(
    references("route.ts", [
      "const jar = await cookies();",
      "jar.set(name, value);",
      'return fetch("/auth/federated/finish");',
    ].join("\n")),
    ["route.ts cookie store set", "route.ts /auth/federated/finish"],
  );
});
