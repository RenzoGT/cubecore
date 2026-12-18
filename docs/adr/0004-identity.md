# 0004 · Evaluate managed credentials with CubeCore sessions

Proposed · 18 December 2026 · [Authentication options and tests](../../specs/authentication/README.md)

CubeCore owns accounts and authorization. WCA linking is optional after sign-in. Using WCA as the primary login would exclude people who have never competed.

Test a managed credential adapter for password and Google sign-in. Google Identity Platform through Firebase Authentication is the first candidate. Keep the application session, sign-in challenge and offline authorization in Go. Trial a single-use five-minute inbox check on password login and a seven-day offline training grant. A provider token alone must never authorize a product request.

Begin with fakes and a local mailbox. Before selection, exercise AUTH-01 through AUTH-09, including recovery, revocation, browser redirects and concurrent redemption. Measure daily email limits and account abuse costs against the whole beta budget. If these checks fail, compare internal credentials with the ongoing cost of password recovery and incident response. Record the chosen provider and challenge policy separately.
