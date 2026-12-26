---
title: Framework-agnostic Uniswap Widget Core
description: TypeScript API for Uniswap quotes, swaps, token search, RPC providers, pool lookup, dynamic fees, shared types, and widget themes.
---

<!--
This page mirrors packages/core/README.md (the npm README) so there is a
single source of truth. Edit that README to change this page.
-->

<!--@include: ../../packages/core/README.md-->

## Swap safeguards

Use a Base V2 pair and a signer connected to chain 8453. Keep input and output
amounts as decimal strings. Pass the quoted output to `executeSwap` unchanged.
Set `slippageBps: 50` for 0.5% tolerance or omit it for zero tolerance.
The minimum is rounded down to whole token base units and must stay positive.
New approvals default to the exact input amount. Set `approvalMode: "unlimited"`
only when you intend to grant maximum allowance. Existing allowances are reused.
`onSwap` runs after successful confirmation and reports the quote, which can
differ from the amount received.
