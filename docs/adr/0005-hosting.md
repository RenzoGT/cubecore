# 0005 · Evaluate a small host with private object storage

Proposed · 18 December 2026 · [Cost model](../infrastructure/costs.md) · [Recovery and release checks](../infrastructure/hosting.md)

The target is R$50–150 per month for a closed beta. Of the three modeled packages, only a DigitalOcean VPS with PostgreSQL on the same host and private Cloudflare R2 fits at 100 and 1,000 active members. That package concentrates database, app and encoder failures on one host.

Test representative clips under concurrent API and sync traffic. Repeat with the WCA importer. Measure memory pressure, latency, failed writes and queue age. Rehearse an encrypted backup restore to an empty host. Exercise signed media expiry and access revocation. Include identity, logs, backups, exchange variation and taxes when reviewing the final bill.

Reject the configuration if recovery, visibility or capacity checks fail. Compare a separate encoder and managed database against the revised budget before any purchase. Favor Terraform after provider selection. This record grants no approval for provisioning.
