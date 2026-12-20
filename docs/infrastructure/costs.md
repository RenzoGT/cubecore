# Monthly hosting model for the Brazilian beta

18 December 2026 · USD list prices · [Architecture and release plan](hosting.md)

See the [updated video comparison](video-beta.md) for managed alternatives on the same VPS base. **Original three-package comparison.** A single DigitalOcean VPS with private R2 storage is the only modeled package below R$150 per month for 100 and 1,000 active members. The estimate is **R$77.48** and **R$125.99** respectively. The latter leaves only R$11.41 after a 10% contingency. If the application needs a bigger host or a dedicated encoder, revisit the budget before scaling. None of these packages fits the original budget at 10,000 MAU.

All figures are planning estimates for one 30-day month. They are neither capacity guarantees nor invoices. No resources were provisioned. One monthly active user (MAU) means one distinct signed-in member active that month. MAU alone cannot predict concurrency or viewing habits.

## Scenario totals

Base includes the selected compute size, database, non-video storage, backup traffic, web traffic, domain allowance, transactional email and operations reserve. The video column is the **incremental bill on the selected host**. Local encoding consumes capacity already in base. USD components use three decimals to expose small charges. BRL uses the unrounded total.

| Package | MAU | Base USD | Video USD | Total USD | Total BRL | BRL with 10% reserve |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A · VPS + R2 | 100 | 13.532 | 0.000 | 13.532 | 77.48 | 85.23 |
| A · VPS + R2 | 1,000 | 21.820 | 0.185 | 22.005 | 125.99 | 138.59 |
| A · VPS + R2 | 10,000 | 63.255 | 1.813 | 65.068 | 372.55 | 409.81 |
| B · Render + Stream | 100 | 23.332 | 7.000 | 30.332 | 173.67 | 191.04 |
| B · Render + Stream | 1,000 | 42.820 | 25.000 | 67.820 | 388.31 | 427.14 |
| B · Render + Stream | 10,000 | 137.505 | 225.000 | 362.505 | 2,075.56 | 2,283.11 |
| C · AWS Lightsail | 100 | 48.532 | 0.000 | 48.532 | 277.87 | 305.66 |
| C · AWS Lightsail | 1,000 | 50.820 | 0.000 | 50.820 | 290.97 | 320.07 |
| C · AWS Lightsail | 10,000 | 103.700 | 324.000 | 427.700 | 2,448.84 | 2,693.72 |

**Exchange rate.** USD 1 = BRL 5.7256, [Banco Central do Brasil closing PTAX, selling rate](https://ptax.bcb.gov.br/ptax_internet/consultarUltimaCotacaoDolar.do) on 17 December 2026. This page rolls forward. The prior day's buying rate was 5.7250 and was not used. At that reference rate R$150 buys about US$26.20. The optional 10% reserve illustrates exchange movements, card spread, taxes and rounding. It is not a tax calculation. Verify the actual billing entity and exchange rate before purchase.

## Common workload assumptions

Numbers in a column refer to the same population across packages. Use decimal MB and GB for estimates, retaining the billing units in vendor tariffs. Assume a new account with unused included allowances, no temporary credits and one persistent environment. Test data and builds are local or within an existing CI allowance. There is no paid staging, HA, support contract, managed cache, independent video replica or labor charge in these totals.

| Monthly input unless noted | 100 | 1,000 | 10,000 |
| --- | ---: | ---: | ---: |
| Web, API, sync and other public app responses at 10 MB per member | 1 GB | 10 GB | 100 GB |
| Images and posters served directly at another 10 MB per member | 1 GB | 10 GB | 100 GB |
| Compressed daily database export, seven retained | 0.2 GB | 0.5 GB | 2 GB |
| Backup uploads over 30 days | 6 GB | 15 GB | 60 GB |
| Combined images, posters, backups and small objects stored | 5 GB | 10 GB | 40 GB |
| Authentication and recovery emails, two per member | 200 | 2,000 | 20,000 |
| Clips uploaded at 0.2 per member | 20 | 200 | 2,000 |
| Source uploads, 20 MB each | 0.4 GB | 4 GB | 40 GB |
| New encoded minutes at 24 seconds each | 8 | 80 | 800 |
| Stored minutes after six monthly cohorts | 48 | 480 | 4,800 |
| Full plays at 50 per member | 5,000 | 50,000 | 500,000 |
| Delivered minutes | 2,000 | 20,000 | 200,000 |
| Video delivery at 8 MB per full clip | 40 GB | 400 GB | 4,000 GB |
| Average object footprint for six cohorts plus temporary sources | 0.973 GB | 9.733 GB | 97.333 GB |

The six-cohort figure estimates the library size near month six at steady uploads. It does not authorize deleting six-month-old posts. Private object storage assumes one 8 MB fast-start MP4 rendition per clip and an average one-day staging period for 20 MB sources. Posters are in the image allowance. Recalculate with measured sizes, daily storage peaks and actual retention. Source deletion requires a successful validated replacement and an approved retention policy. Managed Stream instead prices stored duration across renditions.

Allow 10 class A operations per uploaded clip plus five per member for other objects and 100 for daily operations. Allow four class B reads per played clip plus 100 per member for other requests. At 10,000 members this gives 70,100 writes and 3 million reads. More ranges, retries and prefetches can change the result.

### Database sizing cross-check

The [database growth exercise](../database/domain.md) counts daily trainers. This budget counts monthly active members. If all 1,000 members trained 60 times each day, a year of original writes at 1 KiB each would take about 20.9 GiB before other data. Do not infer a 0.5 GB compressed dump from that estimate. A 10 GB managed database would already need resizing. Measure the active training fraction, data and index size, WAL peaks, WCA staging space and actual compression before choosing a disk.

For example, if the 1,000-member dump grows from 0.5 to 2 GB, seven copies add 10.5 GB of storage and 30 uploads add 45 GB of transfer per month. With the same media assumptions, A adds about $0.20 in R2 storage and stays inside its transfer allowance. B adds $6.75 of outbound usage plus about $0.20 in storage. These increments exclude any database or VM upgrade.

## Rates checked and calculations

Prices below are vendor list rates retrieved on 18 December 2026. Host sizes, traffic volumes, domain and operations reserves are our planning assumptions. Triples follow the order **100 / 1,000 / 10,000**.

**Shared costs.** Reserve $1.50 per month for a domain ($18 annual estimate, no name or registrar chosen), $0 for bundled DNS and automated TLS, and $0 / $2 / $10 for logs, probes and monitoring beyond local tools. These are allowances, not quotes. Budget [Amazon SES Essentials](https://aws.amazon.com/ses/pricing/) at $0.16 per 1,000 recipients, the initial tier for new accounts, with no attachments or promotional credits. Confirm [production access](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html). Shared totals are $1.532 / $3.820 / $14.700.

### A · Self-managed application, PostgreSQL and video processing

- [DigitalOcean Basic bundled Droplets](https://www.digitalocean.com/pricing/droplets) cost $12 / $18 / $48 for 1 vCPU and 2 GiB, 2 vCPUs and 2 GiB, or 4 vCPUs and 8 GiB. Included SSD is 50 / 60 / 160 GiB and transfer is 2,000 / 3,000 / 5,000 GiB. Keep compiled images and backups off the host when possible. The model uses bundled plans, excluding separately metered v5 configurations.
- [R2 Standard](https://developers.cloudflare.com/r2/pricing/) includes 10 GB-month, 1 million class A and 10 million class B operations monthly. Above those allowances the listed request prices are $4.50 and $0.36 per million respectively, rounded up by billing unit. Direct internet egress is free. **Pricing change** · The December rate is $0.015/GB-month. Cloudflare announced $0.0185 for new subscriptions from January 1, 2027 and existing pay-as-you-go subscriptions from March 15. We model the higher rate throughout.
- Define `R(g) = 0.0185 × max(0, ceil(g) − 10)` for the assumed request volume. Let `g` be combined non-video GB and `v = uploads × (6 × 0.008 + 0.020 / 30)`. Base is shared costs plus VM plus R(g). Incremental video is R(g + v) − R(g). The host sends encoded files and backups to R2, within its included traffic. No playback bytes traverse the VM.

### B · Managed application, managed PostgreSQL and managed video

- [Render Hobby and compute](https://render.com/pricing) has no workspace fee. Next.js and Go each use $7 / $7 / $25 instances with 512 MB / 512 MB / 2 GB. Paid PostgreSQL compute is $6 / $19 / $40 for 256 MB / 1 GB / 2 GB, plus 5 / 10 / 30 GB at $0.30/GB. [Render's worked example](https://render.com/hosting/web-apps) also separates compute from disk.
- [Public outbound bandwidth](https://render.com/docs/outbound-bandwidth) costs $0.15/GB after 5 GB on Hobby. Add web traffic and backup uploads to R2. Budget $0.30 / $3 / $23.25. Use private, same-region app-to-database traffic. Add R(g) for non-video objects. The estimate assumes the personal project remains eligible for Hobby. A Pro workspace is $25/month with 25 GB included and would require recalculation.
- [Cloudflare Stream](https://developers.cloudflare.com/stream/pricing/) includes encoding and ingress. Video costs `$5 × ceil(stored minutes / 1,000) + $1 × delivered minutes / 1,000`. Storage is prepaid in blocks. Delivery is metered, including buffered segments. The 24-second assumption aligns with six four-second segments. Direct uploads reserve capacity until completion or expiry. At 10,000 MAU the fifth storage block leaves just 200 minutes of headroom.

### C · Integrated AWS Lightsail in Northern Virginia

- [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/) lists Linux with public IPv4 at $12 / $12 / $24 for 2 / 2 / 4 GB. Use the encrypted standard managed database at $30 / $30 / $60 for 2 / 2 / 4 GB memory and 80 / 80 / 120 GB disk. The $15 plan lacks data encryption and is excluded.
- Reserve a $5 object bundle with 250 GB storage and 500 GB outbound for private assets and encrypted backups. Northern Virginia overage is $0.023/GB stored and $0.09/GB transferred. In the modeled months storage fits. App and database stay on private links. [Same-region Lightsail bucket-to-instance traffic](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-data-transfer-allowance.html) for processing is exempt. Video reads go directly from the bucket to members.
- Base is shared costs plus compute, database and bucket. At 10,000 members, direct media reads total 4,100 GB. The excess 3,600 GB costs $324. The app server's included capacity cannot absorb bucket overage. Re-price other regions independently. The [São Paulo tariff](https://aws.amazon.com/lightsail/pricing/) lists $0.15/GB bucket transfer overage. At the same excess that line alone reaches $540.

## What changes the decision

| Sensitivity | Budget impact |
| --- | --- |
| One video gets 100,000 additional full plays at the 1,000-member baseline | Adds 800 GB or 40,000 minutes. A adds 400,000 assumed reads within R2's allowance. B adds $40. C goes from 410 GB to 1,210 GB and adds $63.90. Fetching through the app changes all three results. |
| A needs 4 GiB instead of 2 GiB at 1,000 MAU | The $24 bundled VM adds $6. The monthly estimate becomes $28.005 or about R$160.35 before contingency. An extra $6 worker has the same financial effect. |
| Twelve cohorts retained instead of six at 10,000 MAU | A stores another 96 GB, about $1.78 more. B needs ten storage blocks instead of five, adding $25. C stays below 250 GB at the assumed sizes, with little growth room. |
| Replace A's R2 media with [DigitalOcean Spaces](https://www.digitalocean.com/pricing/spaces-object-storage) | $5/month includes 250 GiB and 1 TiB outbound. Excess storage is $0.02/GiB and excess outbound $0.01/GiB. At 1,000 MAU replacing all R2 objects with Spaces adds about $4.82, pushing A to roughly R$154 before contingency. Independent backup isolation must still be addressed. |
| Use A's host with managed Stream at 100 MAU | Replace local encoding and direct MP4 delivery with the $7 Stream estimate. Keep R2 for non-video objects. Total $20.532, about R$117.56. At 1,000 MAU the same choice reaches roughly R$268.07. |

Before provisioning, measure a representative phone clip, a busy feed and a full [WCA import](../architecture/wca.md), including staging disk. Confirm a restore from a compressed copy. Check invoice currency, taxes, payment method, domain renewal, region choice, CI and registry consumption, private playback terms and current tariffs. If the beta needs paid storage for original video recovery or higher availability, price that explicitly before accepting member uploads.
