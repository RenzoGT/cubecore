# WEB1 · BE1 integration handoff

WEB1 consumes no live schema. These are requirements for review against the
BE1 SDL and example responses. Names and representations belong to the reviewed
backend contract.

| Boundary | Minimum needed by the web client |
| --- | --- |
| Current viewer | A protected `me` operation with a stable, opaque CubeCore member ID. The shell can use the handle and display name once returned. An authorized avatar URL may be nullable. The session must belong to an active, verified member before returning a viewer. |
| Anonymous and expired | Document the HTTP status and GraphQL `errors[].extensions.code`, including HTTP 200 with `UNAUTHENTICATED`. Include examples for missing, expired, and revoked sessions and the behavior when the backend is unavailable. The shell requires a positive viewer response to open. |
| Login exchange | Publish same-origin route, method, request fields and outcome examples for primary proof, verification/challenge required, success, invalid or expired proof, throttling and unavailable service. Specify which response issues the app session, which CSRF/Origin rules apply, and how session and refresh cookies are scoped and renewed. The browser must not manufacture or persist session credentials. |
| Session end | Provide the sign-out behavior and cookie clearing contract, whether expiry is returned to the client, and the agreed renewal response and retry rules. Authenticated and auth-exchange responses require `Cache-Control: no-store`. |
| Generated types | Pin the reviewed schema revision and the operation type generation command. Provide synthetic authorized and denied examples suitable for browser tests. |

On the first production integration, resolve the viewer server-side before
rendering private content or embedding it in a React Server Component payload.
Validate a local destination before restoring it and check access on the
target after sign-in. WEB1 discards deep-link paths on sign-in redirect until
that flow is implemented.

The UI's post model is a presentation projection. For BE4/BE5, it needs an
authorized author projection, timestamp, caption, and server-confirmed ready
video with an authorized playback URL, optional poster and captions. The
result needs event, structured time and penalty, and provenance. The web
client formats time for the locale. A WCA result needs a source URL and date
from the matched record. Timer and Manual remain distinct sources. Upload
progress depends on whether the transfer total is known. Processing and
readiness are separate backend outcomes. Confirm the audience before
publishing and preserve the draft across a retry.
