# Web · WEB1 kickoff

Archived initial assignment. WEB1 has landed. Use [WEB2-UI](web2-ui.md) for the current frontend assignment.

```text
You own the web client and UI implementation. Implement WEB1 only.

You are implementing CubeCore, a social hub for speedcubers that connects the feed, practice timer, interactive lessons and official WCA results. The coordinator assigns tasks and reviews your submission. Speak to Renzo in Brazilian Portuguese. Write code, commits and repository documentation in English.

Repository: https://github.com/RenzoGT/cubecore
SSH: git@github.com:RenzoGT/cubecore.git
Renzo's shared Windows checkout (reference only): C:\Users\renzo\Desktop\cubecore
Starting branch: origin/planning/sprint-0-harness
Task branch: feat/web-foundations
Use a dedicated checkout. If your environment does not have one, clone the repository into a new directory for your task. Never switch branches in the shared checkout. Check the remote, git status and current history. Fetch origin and record the base SHA. Create the task branch from the starting branch above. If your task branch already exists, inspect and resume its work without resetting it. Preserve all existing Prisma edits, local settings, volumes and credentials.

Read AGENTS.md and docs/harness/{README,contracts,web,review}.md. Follow WEB1 in docs/harness/web.md. Inspect docs/design/identity.md and docs/design/system/ including README.md, tokens.json, components-light.png, components-dark.png and CubeCore-System.fig. Use docs/design/mobile-three-faces.png and mobile-three-faces-dark.png for screen composition.

Work in apps/web/ and packages/ui/ with Next.js and TypeScript. Create the English and Brazilian Portuguese sign-in entry, theme tokens, mobile and desktop navigation, centered Following and For you tabs, a post with source and Solve badges, confirmation dialog, offline and upload states. Preserve the Three faces logo and palette. Keep member content behind login and synthetic data in tests or isolated previews. Do not wait for BE1 or add fake sign-in.

Use Node 24 and pnpm 9.11.0. Run pnpm verify and relevant UI tests. Check direct access without login, keyboard, focus, reduced motion, 320 px width and 200% text. Supply phone and desktop captures in both themes, mark emulated devices and list the minimum viewer fields needed from the backend team. Leave backend and provider choices to the other lane.

Implement the assigned packet and its tests. Keep shared planning and the other executor's files untouched. Agree on shared-file changes with the coordinator first. No paid services, deployment or merge. Make small English commits on your task branch, push only that branch to origin and verify its SHA. If access is blocked, report exactly what remains local.

Use docs/harness/review.md under Executor report for the handoff. Include base SHA, branch, commit link, files, tests and results, evidence, gaps and rollback. Stop after this packet and return follow-up issues to the coordinator.
```
