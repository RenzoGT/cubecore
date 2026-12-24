# 0007 · React Native for Android and iOS

**Accepted direction by the founder.** [Decision index](README.md) · [Product](../product/prd.md) · [Release sequence](../harness/roadmap.md)

Use React Native for the Android and iOS clients. Keep Next.js for the web and PWA. The [three-framework competition](https://github.com/RenzoGT/cubecore/tree/a60af761c04d6460e9bdd7bd6f9c34ba02caa9aa/docs/harness/mobile-spike) is retired. Its fixture ideas may inform acceptance. No Flutter or Kotlin comparison is required. This decision comes from the product owner, without comparative performance measurements.

## Rationale and boundaries

The team already works with React. Aim for one mobile product codebase and prefer TypeScript as an implementation starting point. Assess sharing API operations and generated types, pure scoring and timer rules, notation, translations, design tokens and reference fixtures. Check each module for browser dependencies before reuse. Share behavioral specifications even when implementations differ.

Use native presentation and platform adapters for navigation, lifecycle, timing, storage, private session state, video, accessibility and 3D where needed. Do not assume a Next.js page, CSS animation, browser storage, cookie flow or service worker can be copied into a native app. Preserve account-scoped offline work, explicit publication and independent authorization on every platform.

## Sequence and consequences

Prepare a dependency and reuse map now. Retain the founder phone and installable PWA milestone around 80–90% MVP readiness. Prioritize the production mobile client after web beta. The decision does not authorize a new app scaffold, cloud resources or store accounts in this round. Expo versus a different React Native setup, navigation, storage, rendering, build services and release tooling remain open.

For the first mobile slice, plan a touch solve, offline persistence and return, then the post handoff. Include foreground interruption, platform timing, two-account isolation, duplicate-free sync, accessibility, video playback and 3D frame behavior in the device plan. Require measurements on Android and iOS separately. Budget for native modules and platform-specific testing. Revisit a stack decision only against a measured product constraint.
