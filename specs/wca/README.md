# WCA profile and competition discovery

A signed-in member can view published results and competition dates without linking their own account. Linking is optional and proves identity. Follow the [WCA integration contract](../../docs/architecture/wca.md) for the OAuth callback, import format, attribution and refresh policy. Exercise normal CI against fixtures and reserve live OAuth checks for a registered application.

## Acceptance tests

| ID | Action | Observable result |
| --- | --- | --- |
| WCA-01 | Deny consent, replay a state value, or switch accounts during the redirect | Do not create, transfer or replace a link. No code or token appears in client data or logs |
| WCA-02 | Verify an account with no competitor ID. Later reconnect after a claim | Show the linked account without fabricating results, then resolve the ID and original WCA profile |
| WCA-03 | Two members try to claim one WCA identity, then the owner unlinks | At most one link exists. A conflict never discloses the owner. Removal clears the association and dependent badge |
| WCA-04 | Parse 842, -1, -2 and 0 in a timed event, plus a Fewest Moves average of 2867 | Show 8.42 s, DNF, DNS, no result and 28.67 moves. No practice time affects those values |
| WCA-05 | Replay, truncate or change the major version of an imported archive | Keep one valid active snapshot and attribution date. Do not duplicate news or replace it with partial data |
| WCA-06 | Paginate across a repeated start date, a reschedule, an empty page and a cancellation | One event per external ID with correct local dates, source link and explicit cancellation status |
| WCA-07 | Disable the provider after a successful refresh | Keep dated results visible, show freshness and preserve independent CubeCore login, training and posting |
