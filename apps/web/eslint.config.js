import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [{ ignores: ["public/training-assets/**"] }, ...nextJsConfig];
