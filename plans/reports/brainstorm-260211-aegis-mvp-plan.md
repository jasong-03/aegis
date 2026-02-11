# AEGIS MVP — Phased Implementation Plan

**Date:** 2026-02-11
**Deadline:** 2026-02-11 23:00 PST
**Available Time:** ~10-12 hours
**Scope:** MVP Demo — DelegationCap + Passkey Approval + Basic Audit Log
**Sui Experience:** Advanced

---

## Problem Statement

Build a hackathon-winning demo of AEGIS — a security middleware for AI agents on Sui — from zero code in ~10 hours. Must demonstrate the core thesis: Sui's primitives (Move linear types, Passkeys, Walrus, SEAL) compose into a trust infrastructure for autonomous agents.

## Scope Decision: Why MVP Is the Right Call

The PRD describes 3 full layers + 5 agents + web page. With 10h and zero infra, full scope = death by a thousand cuts. MVP focuses on **depth over breadth**:

- **DelegationCap** — The most Sui-differentiated feature (linear types, compile-time safety). This IS the thesis.
- **Passkey approval** — The "wow factor" for judges (fingerprint to approve an agent TX on Sui, zero MetaMask).
- **Basic audit log** — Proves the AuditChain concept with hash-chaining, even if SEAL/Walrus is simplified.
- **2-3 Discord bots** — Enough to show the multi-agent swarm concept without over-engineering.

**What we cut:** NegotiateMove (Party Objects), MoveGuard (LLM auditor), Guard Agent, full SEAL integration. These can be mentioned as "production roadmap" in the submission.

---

## Phase Breakdown

### Phase 1: Foundation & Infra (1h)
**Goal:** Everything scaffolded, wallet funded, Discord ready.

| Task | Time | Details |
|------|------|---------|
| Create Sui testnet wallet | 5m | `sui client new-address ed25519`, request testnet SUI from faucet |
| Create Discord application + bot | 15m | Discord Developer Portal → New App → Bot token. Create 2 bot apps (Vault Agent, Scout Agent). Or 1 bot with multiple prefixes if faster. |
| Create Discord test server | 10m | Create server, channels: #vault-control, #approvals, #agent-ops, #audit-log. Invite bots. |
| Scaffold project structure | 15m | Monorepo with: `contracts/` (Move), `bot/` (TS/Discord.js), `web/` (approval page) |
| Install dependencies | 15m | `@mysten/sui`, `discord.js`, Move project init |

**Deliverable:** Project structure, funded wallet, bots showing online in Discord.

**Directory structure:**
```
moltbot/
  contracts/
    aegis/
      Move.toml
      sources/
        delegation.move
        wallet.move
        audit.move
  bot/
    package.json
    src/
      index.ts          # Bot entry point
      commands/
        delegate.ts
        revoke.ts
        status.ts
      agents/
        vault.ts         # Vault Agent logic
        scout.ts         # Scout Agent logic
      sui/
        client.ts        # Sui SDK wrapper
        delegation.ts    # DelegationCap interactions
  web/
    index.html           # Passkey approval page
    app.js               # WebAuthn + Sui signing logic
    style.css
  docker-compose.yml     # Optional, only if time permits
```

---

### Phase 2: Move Contracts (2.5h)
**Goal:** Core contracts deployed to testnet, tested via CLI.

This is the crown jewel. Judges will read the Move code — it must be clean and demonstrate linear type safety.

| Task | Time | Details |
|------|------|---------|
| `delegation.move` | 60m | DelegationCap struct (key only, no copy/drop). Functions: `create_delegation`, `revoke_delegation`, `check_authorization`, `spend_within_cap`. Daily usage tracking with epoch-based reset. Protocol whitelist. |
| `wallet.move` | 45m | AgentWallet struct. `propose_transaction` (creates PendingApproval shared object). `execute_with_delegation` (consumes approval + checks DelegationCap). `emergency_freeze`. |
| `audit.move` | 30m | AuditEntry struct with prev_hash chain. `commit_entry` (takes action_hash, input_hash, prev_hash, optional walrus_blob_id). `verify_chain` (checks hash continuity). |
| Deploy + test | 15m | `sui move build`, `sui client publish`, test flows via CLI |

**Key design decisions:**
- DelegationCap has `key` ability ONLY — compiler enforces non-duplicability and no silent drop
- PendingApproval is a **shared object** so both agent and human can interact with it
- AuditEntry uses `vector<u8>` for hashes — keeps it simple, no custom hash module needed
- Daily cap reset uses `tx_context::epoch()` — built-in Sui mechanism

**Deliverable:** 3 Move modules deployed to testnet. Can demo: create delegation → check authorization → spend → daily reset → revoke.

---

### Phase 3: Discord Bot (2.5h)
**Goal:** 2 bots running in Discord, slash commands working, connected to on-chain contracts.

| Task | Time | Details |
|------|------|---------|
| Bot framework setup | 20m | discord.js v14, register slash commands, basic event handling |
| Sui client wrapper | 20m | @mysten/sui connection to testnet. Helper functions for reading objects, executing TXs. |
| `/delegate` command | 30m | Vault Agent creates DelegationCap on-chain. Responds with cap details. |
| `/revoke` command | 20m | Vault Agent destroys DelegationCap. Confirms revocation. |
| `/status` command | 20m | Reads all active DelegationCaps, formats as embed. |
| Scout Agent auto-behavior | 40m | Simulated DeFi monitoring (hardcoded/scripted). Posts proposals in #agent-ops. When amount exceeds threshold → posts approval link in #approvals. |
| Auditor logging | 20m | After each TX, auto-commit AuditEntry to chain. Post hash + entry ID in #audit-log. |

**Simplification decisions:**
- Use 1 Discord bot application with 2 "personas" (different names/avatars per channel via webhooks) — saves bot token management overhead
- Scout Agent behavior is scripted/triggered (not actually monitoring DeFi in real-time) — reliable for demo
- Auditor is a function called after each action, not a separate process — simpler, same visual result

**Deliverable:** Discord commands work end-to-end. Scout proposes TX → posts approval link. Auditor logs entries.

---

### Phase 4: Passkey Approval Page (2h)
**Goal:** Web page where human approves agent TX via fingerprint/Face ID.

This is the biggest "wow" moment in the demo. Must work flawlessly.

| Task | Time | Details |
|------|------|---------|
| HTML/CSS approval page | 30m | Single page: TX details card, "Approve with Passkey" button, "Reject" link. Clean, minimal design matching the wireframe in architecture.md. |
| Passkey registration flow | 30m | First-time: WebAuthn `navigator.credentials.create()`. Store credential ID. This can happen during `/delegate` setup or on first page visit. |
| Passkey signing flow | 40m | On approve: fetch PendingApproval object from Sui → serialize TX → WebAuthn `navigator.credentials.get()` → sign with Passkey → assemble multisig (agent sig + human Passkey sig) → submit to Sui. |
| Integration with Discord flow | 20m | Approval link in Discord opens the page with TX ID in URL. After approval, page shows confirmation. Scout Agent detects on-chain TX completion → posts confirmation in #agent-ops. |

**Technical notes:**
- Passkey requires HTTPS — use localhost with self-signed cert or deploy to Vercel
- @mysten/sui has native Passkey support — use `PasskeyProvider` or equivalent
- PendingApproval shared object contains serialized TX bytes — page reads this
- Fallback: if Passkey doesn't work in demo browser, pre-record that segment of demo video

**Deliverable:** Click link from Discord → see TX details → tap fingerprint → TX approved and confirmed on-chain.

---

### Phase 5: Walrus Audit Integration (1h)
**Goal:** Audit entries stored on Walrus with hash-chain verification.

| Task | Time | Details |
|------|------|---------|
| Walrus CLI integration | 30m | Store audit log JSON blobs on Walrus testnet. Get blob_id back. |
| Wire blob_id to AuditEntry | 15m | Include Walrus blob_id in on-chain AuditEntry. |
| `/audit-verify` command | 15m | Read AuditEntry chain, re-compute hashes, verify continuity. Post result. |

**Fallback if Walrus testnet is down:** Store blobs locally, hardcode blob_ids, mention Walrus integration in submission as "production-ready pending testnet stability."

**Deliverable:** Audit entries reference Walrus blobs. Tamper detection demo works.

---

### Phase 6: Demo & Submission (1.5h)
**Goal:** Recorded demo video + DeepSurge submission.

| Task | Time | Details |
|------|------|---------|
| Rehearse demo flow | 15m | Run through the 5-minute script from architecture.md Section 9 (adapted for MVP scope). |
| Record demo video | 30m | Screen recording. Show: Discord server → /delegate → Scout proposes → Passkey approval → TX confirmed → audit log → /revoke → agent blocked. |
| DeepSurge submission | 30m | Write project description, upload video, link GitHub repo. |
| Final testing | 15m | Verify all commands work. Ensure testnet contracts are live. |

**Deliverable:** 5-minute demo video. DeepSurge submission complete.

---

## Critical Path & Dependencies

```
Phase 1 (Foundation)
  |
  v
Phase 2 (Move Contracts) -----> Phase 3 (Discord Bot) -----> Phase 5 (Walrus Audit)
                            |                              |
                            +----> Phase 4 (Passkey Page) -+
                                                           |
                                                           v
                                                    Phase 6 (Demo)
```

- Phase 2 blocks everything else (contracts must be deployed first)
- Phase 3 and 4 can be **partially parallelized** if working with someone, but sequentially if solo
- Phase 5 is independent once Phase 2 contracts are deployed
- Phase 6 requires all previous phases

---

## Risk Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Move compilation errors eat time | High — blocks all downstream work | Start with minimal contracts. Compile frequently. Add features incrementally. |
| Passkey browser compatibility | High — demo-breaking | Test early in Phase 4. Pre-record Passkey segment as backup. Fallback to Sui CLI multisig. |
| Walrus testnet down | Medium — lose one demo segment | Fallback to local storage + simulated blob IDs. Explain SEAL/Walrus in submission text. |
| Discord rate limits / bot issues | Medium — demo UX degradation | Use webhooks for multi-persona instead of multiple bots. Test commands early. |
| Running out of time | High — incomplete demo | **Hard cutoffs:** Phase 2 done by hour 3.5. Phase 3 done by hour 6. Phase 4 done by hour 8. If behind, cut Walrus integration and go straight to demo recording with what works. |

---

## Hard Cutoff Rules

1. **Hour 4 checkpoint:** Move contracts MUST be deployed and tested via CLI. If not, simplify contracts drastically (remove daily cap tracking, remove protocol whitelist — keep only basic create/revoke).
2. **Hour 7 checkpoint:** Discord bot MUST have `/delegate` and `/revoke` working end-to-end. If not, abandon multi-bot approach, use single bot with simulated Scout behavior.
3. **Hour 9 checkpoint:** Passkey page MUST work. If not, pre-record a Passkey demo segment and use CLI multisig for live demo.
4. **Hour 10:** Stop building. Record demo. Write submission. Period.

---

## What to Mention in Submission (But Not Build)

These show judges you've thought deeply, even if not implemented:
- **NegotiateMove layer** — Party Object negotiation state machine
- **Guard Agent** — Anomaly detection and inter-agent alerting
- **SEAL encryption** — Policy-gated decryption for audit logs
- **zkLogin** — Organizational fleet management via OAuth
- **MoveGuard** — LLM-based Move contract auditor
- **Full 5-agent swarm** — Production architecture with Docker isolation

---

## Success Criteria

| Criterion | Minimum | Target |
|-----------|---------|--------|
| Move contracts | DelegationCap create/revoke works | Full daily cap, protocol whitelist, audit chain |
| Discord bot | 1 bot with /delegate and /revoke | 2 bots (Vault + Scout) with approval flow |
| Passkey | Works in recording | Works live |
| Audit chain | On-chain hash entries | + Walrus blob storage |
| Demo video | 3-minute walkthrough | 5-minute polished demo |
| Submission | Text + video | Text + video + GitHub with clean README |

---

## Recommended Execution Order (Solo Developer)

| Block | Hours | What to Build |
|-------|-------|---------------|
| Block 1 | 0-1 | Phase 1: Scaffold everything. Get wallet, Discord server, bots online. |
| Block 2 | 1-3.5 | Phase 2: Move contracts. Deploy to testnet. Test via CLI. |
| Block 3 | 3.5-6 | Phase 3: Discord bot. Wire to contracts. /delegate, /revoke, Scout behavior. |
| Block 4 | 6-8 | Phase 4: Passkey approval page. WebAuthn integration. End-to-end flow. |
| Block 5 | 8-9 | Phase 5: Walrus audit integration (if time). Otherwise polish existing features. |
| Block 6 | 9-10.5 | Phase 6: Demo recording + DeepSurge submission. |
| Buffer | 10.5-12 | Fix anything broken. Re-record if needed. Submit. |

---

## Technology Choices

| Component | Choice | Rationale |
|-----------|--------|-----------|
| Move framework | Sui Move (latest) | Required. |
| Bot runtime | TypeScript + discord.js v14 | Fastest Discord bot framework. Direct @mysten/sui SDK integration. |
| Approval page | Static HTML + vanilla JS | No build step. No framework overhead. Ship fast. |
| Sui SDK | @mysten/sui (latest) | Official SDK. Passkey support built-in. |
| Deployment | Local dev + testnet | No time for production hosting. Vercel for web page if needed. |
| Package manager | pnpm or bun | Fast installs. |

---

## Final Assessment

**Feasibility: HIGH** for MVP scope with advanced Sui experience.

The critical bottleneck is Phase 2 (Move contracts) — if those land cleanly, everything downstream is wiring. The Passkey page is the riskiest UX component but has the highest demo impact.

The MVP scope wisely demonstrates the thesis (Sui primitives > Ethereum middleware for agent safety) with 4-5 Sui primitives (Move linear types, Passkeys, multisig, Walrus, PTBs) instead of all 7. That's still more than most competitors will use.

**Bottom line:** Ship the DelegationCap deep, nail the Passkey moment, show the audit chain, record a compelling video. Let the architecture doc and submission text carry the vision for layers 2 and 3.
