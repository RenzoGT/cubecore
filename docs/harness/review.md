# Coordination, versioning and review

[Board](README.md) · [Roadmap](roadmap.md) · [Repository setup](../../README.md)

## Branch names

Use `<type>/<short-description>` in lowercase with hyphens. Choose the prefix by purpose, such as `planning/`, `feat/`, `fix/`, `docs/` or `chore/`. Keep names independent of the person, model or tool doing the work. An ownership change does not require a new branch.

## Working loop

1. The coordinator identifies the ready task, accepted base SHA and owner. Fetch origin and start new tasks from `origin/main` unless the board explicitly identifies a different prerequisite. Record the base SHA. Check `git status --short --branch` before changing files.
2. Each executor uses an isolated branch such as `feat/go-bootstrap` or `feat/web-foundations`. Start from the same accepted baseline for independent work. For a dependent packet include the accepted prerequisite commits. Never assume another local checkout has them.
3. Commit cohesive changes with English messages such as `feat(api): protect the current member query`. Stage only owned paths. Check `git diff --cached --stat` and `git diff --cached --check`. Exclude local secrets, credentials, personal data, caches, unrelated changes and test recordings containing real accounts.
4. Publish the task branch to the existing GitHub remote and verify its SHA. The coordinator opens one draft pull request to `main` per active branch, including planning changes. Reuse the PR for corrections. Include the packet, scope, test evidence, blockers and rollback. Never force-push shared history. Skip branches already contained in `main`.
5. The coordinator reviews the diff against the assigned IDs, reruns relevant checks from the submitted revision and tests interactions with accepted changes. Send concrete failures back to the owner with reproduction steps. Review corrections on the same task branch. Record the resulting commit and remaining risks on the board.
6. After the coordinator approves the submitted scope, mark the PR ready. Check the latest base and head, required GitHub approvals, open review findings and CI. Passing CI alone cannot clear a product or database blocker. If the head changes, review the new changes and repeat the relevant checks. Respect repository protections. Never bypass a required reviewer.
7. Merge approved changes one PR at a time against the reviewed head SHA. Verify the merge commit, resulting tree and main workflow. Keep deployment separate. For overlapping work integrate the contract producer first, regenerate the consumer and rerun tests. If a regression appears, revert the offending change through a PR. Schema and data recovery require their own tested procedures.
8. [Retire the merged worktree](herdr.md#after-every-merge) as part of closing each PR. Record the removed path or the specific blocker in the handoff.

## Executor report

Copy the following into the handoff or draft PR. Use one line per observed test result.

```text
Task / executor / status
Base SHA / branch / head SHA / GitHub link
Files changed and intentional exclusions
Contract published or consumed and revision
Acceptance ID | environment | action | expected | observed | pass/fail/untested
Commands and exit codes
Screenshots or sanitized fixtures where applicable
Known gaps, blockers and decision needed
Rollback procedure and recommended next task
```

## Review gates

Run `pnpm verify` at the repository root for the JS workspaces, specs and cube references. Run `docker compose config --quiet` after changes to Compose. These checks do not start services, execute Go or prove a user journey. For Go changes require the module tests, race checks where supported, regenerated bindings, migration and PostgreSQL integration evidence. Browser changes require both languages and themes, keyboard, touch, reduced motion and narrow-screen evidence. Distinguish emulation from a real phone.

**G1 · Two accounts and five attempts.** Prove anonymous denial, sign in A, enroll, close every tab, reopen offline, save five solves and switch to B without exposing A. Reauthenticate A, drop a sync acknowledgement, replay twice and count exactly five on device and server. Exercise a penalty edit and a conflict. Record browser and database versions and unresolved device gaps.

**G2 · Video to practice.** Share a video solve explicitly, confirm a follower can watch and comment, open Sune, step through the seven moves, practice and return. Revoke access, retry nested reads, saved links and media. Check the WCA label and source date during provider downtime. Report mocked paths separately. A demo may use labeled fixtures. Live integration status requires provider evidence.

The coordinator reviews changes, records decisions and manages versions. Product implementation, test authoring and defect fixes stay with the assigned executors. Renzo retains decisions on product changes, vendor commitments and public release.
