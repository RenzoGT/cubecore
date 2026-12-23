export class PreviewError extends Error {
  constructor(category, message) {
    super(message);
    this.category = category;
  }
}

export function diagnostic(error) {
  if (error instanceof PreviewError) {
    return { category: error.category, error: error.message };
  }
  if (["EACCES", "EPERM"].includes(error?.code)) {
    return {
      category: "permission",
      error: "The preview lacks filesystem or process access.",
    };
  }
  if (error?.code === "ENOSPC") {
    return {
      category: "storage",
      error: "There is insufficient space for the preview workspace.",
    };
  }
  return {
    category: "unexpected",
    error: "The preview operation failed unexpectedly.",
  };
}

export function commandFailure(name, result, output) {
  const { code, error } = result;
  const categories = [
    [
      "dependency",
      "command missing or not executable",
      () =>
        ["ENOENT", "ENOEXEC"].includes(error) ||
        /not recognized as an internal or external command|command not found/i.test(
          output,
        ),
    ],
    [
      "port-in-use",
      "port already in use",
      () => /EADDRINUSE|address already in use|could not bind/i.test(output),
    ],
    [
      "network",
      "dependency fetch failed",
      () => /ECONNREFUSED|ENOTFOUND|ERR_PNPM_FETCH|proxyconnect/i.test(output),
    ],
    [
      "permission",
      "access denied",
      () =>
        /access is denied|permission denied|EPERM/i.test(output) ||
        ["EACCES", "EPERM"].includes(error),
    ],
    [
      "storage",
      "insufficient space",
      () => /ENOSPC|no space left on device/i.test(output),
    ],
    [
      "package-cache",
      "frozen lockfile or offline store unavailable",
      () =>
        /ERR_PNPM_(?:OUTDATED_LOCKFILE|NO_OFFLINE_(?:TARBALL|META|PKG)_FOUND|FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE)/u.test(
          output,
        ),
    ],
    [
      "postgres-installation",
      "PostgreSQL support files are missing (check postgresql.conf.sample)",
      () =>
        name === "PostgreSQL initdb" &&
        /postgresql\.conf\.sample/u.test(output),
    ],
    [
      "go-fixture",
      "offline grant fixture bytes differ (check LF line endings)",
      () =>
        name === "go test ./..." &&
        /offline-grant-vectors\.json is stale/u.test(output),
    ],
    [
      "process-ownership",
      "Windows could not attach the command to its private job",
      () => error === "WINDOWS_JOB",
    ],
  ];
  const [category, hint] = categories.find(([, , matches]) => matches()) ?? [
    "command-failed",
    Number.isInteger(code) ? `exit ${code}` : "no exit result",
  ];
  return new PreviewError(category, `${name} failed (${hint}).`);
}
