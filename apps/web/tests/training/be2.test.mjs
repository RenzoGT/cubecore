import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { localAccess } from "../../features/training/access.ts";
import {
  createInstallation,
  proveInstallation,
  thumbprint,
  verifyGrant,
} from "../../features/training/be2-grant.ts";
import {
  formatTime,
  formatRawSeconds,
} from "../../features/training/format.ts";

const vectors = JSON.parse(
  await readFile(
    new URL(
      "../../../../services/api/docs/offline-grant-vectors.json",
      import.meta.url,
    ),
    "utf8",
  ),
);

for (const vector of vectors.cases) {
  test("BE2 grant vector " + vector.id, async () => {
    const fields = vector.local;
    const grant = await verifyGrant(
      vector.grant,
      vectors.keys,
      {
        id: fields.installationId,
        jkt: fields.installationJkt,
        prove: async () => true,
      },
      fields.member,
    );
    const gate = {
      generation: "test",
      member: fields.loggedOut ? null : fields.member,
      installation: fields.installationId,
      observedAt: Date.parse(fields.lastSeen),
    };
    const access = localAccess(gate, grant, Date.parse(fields.now));
    assert.equal(access?.mode ?? "LOCKED", vector.expected.mode);
    assert.notEqual(access?.mode, "ONLINE");
  });
}

test("real installation proof uses a non-exportable device key", async () => {
  const [installation, wrong] = await Promise.all([
    createInstallation(),
    createInstallation(),
  ]);
  assert.equal(installation.privateKey.extractable, false);
  assert.equal(
    await proveInstallation(installation.privateKey, installation.publicKey),
    true,
  );
  assert.equal(
    await proveInstallation(wrong.privateKey, installation.publicKey),
    false,
  );
  for (const vector of Object.values(vectors.installations)) {
    assert.equal(await thumbprint(vector.publicKey), vector.jkt);
  }
});

test("a signed envelope still requires proof that the installation key can sign", async () => {
  const { grant, local } = vectors.cases[0];
  assert.equal(
    await verifyGrant(
      grant,
      vectors.keys,
      {
        id: local.installationId,
        jkt: local.installationJkt,
        prove: async () => false,
      },
      local.member,
    ),
    null,
  );
});

test("timer display uses decimal points and truncates at the existing precision", () => {
  assert.equal(formatTime(8429), "8.42");
  assert.equal(formatTime(62349), "1:02.34");
  assert.equal(formatTime(8429 + 2000), "10.42");
  assert.equal(formatRawSeconds(8429), "8.429");
  assert.equal(formatTime(600999), "10:00");
  assert.equal(formatTime(null), "DNF");
});
