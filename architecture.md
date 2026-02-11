# AEGIS — UI & Agent Swarm Architecture
**Discord Multi-Agent Swarm + Web Passkey Approval**  
Companion to AEGIS PRD — February 10, 2026

| Field        | Value                                |
| ------------ | ------------------------------------ |
| Interface    | Discord Bot (OpenClaw) + Web approval page |
| Agent Mode   | Multi-agent swarm (specialized roles) |
| Approval Flow | Passkey (WebAuthn) via linked web page |
| Hackathon    | Sui Open — Calling All Agents        |
| Track        | Track 1: Safety & Security            |

---

## 1. User Experience Overview
AEGIS has two touchpoints: a Discord server where agents live and work, and a minimal web page where humans approve high-risk actions via fingerprint/Face ID. The user never leaves Discord except to tap a Passkey approval. Everything else — commands, monitoring, alerts, audit trails — happens inside Discord channels.

### 1.1 The Two Interfaces

| Interface        | What User Sees | Technical Layer |
| ---------------- | -------------- | --------------- |
| Discord Server  | Chat channels with specialized AI agents. User types commands, reads agent responses, views alerts. Feels like a team Slack with AI teammates. | OpenClaw agents running in containers, each connected to Discord via Channel Adapter. Gateway routes messages to correct agent sessions. |
| Approval Web Page | Single-page site showing pending action details (amount, destination, reason). One button: 'Approve with Passkey'. Tap fingerprint → done. Page auto-closes. | Lightweight Next.js/static page. Calls @mysten/sui SDK for Passkey signing. Posts signed TX back to Sui. No backend needed — purely client-side. |

### 1.2 Typical User Journey (60 Seconds)
1. User joins the AEGIS Discord server and sees 5-6 channels, each with a specialized agent bot.
2. User types in #vault-control: `/delegate --agent scout --budget 50SUI --duration 7d --protocols cetus,navi`
3. The Vault Agent responds: "✅ DelegationCap created. Scout Agent now has 50 SUI/day budget for Cetus and NAVI. Expires Feb 17."
4. The Scout Agent in #agent-ops begins monitoring DeFi opportunities autonomously. It posts updates: "Found 12.3% APY on NAVI USDC vault. Proposing 20 SUI deposit."
5. Because 20 SUI exceeds the per-tx threshold, the Scout Agent posts in #approvals: "⚠️ Approval needed: Deposit 20 SUI to NAVI USDC vault. [Approve →](https://aegis.app/approve/tx-abc123)"
6. User clicks the link → web page shows TX details → taps fingerprint → Passkey signs the Sui TX → page shows "✅ Approved" → auto-closes.
7. Scout Agent in #agent-ops confirms: "✅ 20 SUI deposited to NAVI USDC vault. TX: 0xabc...123. Logged to AuditChain."
8. Meanwhile, the Auditor Agent in #audit-log silently records: every step is SEAL-encrypted and stored on Walrus with hash-chain linking.
 
## 2. Discord Server Architecture

### 2.1 Channel Structure
The Discord server is organized into three channel categories, each serving a distinct purpose. This structure maps directly to AEGIS's three architecture layers.

| Category      | Channel       | Agent(s)              | Purpose | Who Posts |
| ------------- | -------------- | --------------------- | ------- | --------- |
| 🛡️ Command   | #vault-control | Vault Agent           | Delegation management: create, revoke, modify agent permissions | Human commands → Vault Agent responds |
| 🛡️ Command   | #approvals     | All agents            | Pending human approvals with Passkey links. Elevated-tier actions queue here. | Agents post requests → Human clicks approve links |
| 🛡️ Command   | #emergency     | Vault Agent           | Emergency freeze, revocation. `/freeze-all` kills all agent delegations instantly. | Human only (emergency commands) |
| 🤖 Operations | #agent-ops    | Scout, Guard, Negotiator | Agent activity feed: what agents are doing, proposals, results | Agents post updates → Human observes |
| 🤖 Operations | #agent-chat   | All agents            | Inter-agent communication: agents coordinate and negotiate with each other here | Agents only (humans can read) |
| 🤖 Operations | #alerts       | Guard Agent           | Security alerts: blocked commands, suspicious activity, anomaly detection | Guard Agent posts → Human reads |
| 📊 Audit     | #audit-log     | Auditor Agent         | Continuous stream of AuditChain entries: action hashes, Walrus blob IDs, chain integrity status | Auditor Agent only (append-only) |
| 📊 Audit     | #negotiations  | Negotiator Agent      | Party Object negotiation transcripts: proposals, counters, agreements, deployed contracts | Negotiator Agent + counterparty agents |

### 2.2 Why This Channel Structure Matters
This isn't just organization — it maps to security isolation. Each channel category has different permission levels:
Command channels: Human write + Agent respond. Only humans can initiate delegation changes or emergency actions. Agents can post approval requests but cannot self-approve.
Operations channels: Agent write + Human read. Agents operate autonomously here within their DelegationCap limits. Humans observe but don't need to intervene for routine operations.
Audit channels: Agent append-only + Everyone read. The Auditor Agent writes but cannot edit or delete previous entries. This mirrors AuditChain's on-chain immutability in the Discord UX.
 
## 3. Agent Swarm: Roles & Responsibilities
AEGIS runs 5 specialized agents, each as a separate OpenClaw instance in its own container. Specialization is critical: a single god-agent with all permissions is the exact anti-pattern AEGIS exists to prevent.

| Agent | Icon & Name     | Sui Capabilities | OpenClaw Tools | Channels |
| ----- | --------------- | ---------------- | -------------- | -------- |
| 1     | 🛡️ Vault Agent  | Creates/revokes DelegationCaps. Manages multisig wallet. No spending authority itself. | Shell (Sui CLI only), no browser, no filesystem | #vault-control, #emergency, #approvals |
| 2     | 🔍 Scout Agent  | Proposes TXs within DelegationCap limits. Reads on-chain state. Cannot modify delegations. | Browser (DeFi UIs, explorers), Shell (limited to curl, sui client) | #agent-ops, #approvals, #agent-chat |
| 3     | 🛡️ Guard Agent | Monitors on-chain events. Detects anomalies (large outflows, unexpected protocols). Can trigger alerts. | Shell (monitoring scripts, log analysis), no browser, read-only filesystem | #alerts, #agent-chat, #approvals |
| 4     | 📝 Auditor Agent | Commits AuditEntries to chain. Stores encrypted logs on Walrus via SEAL. Verifies hash-chain integrity. | Shell (Walrus CLI, SEAL CLI, Sui CLI), no browser, read-only to other agents' logs | #audit-log (append-only) |
| 5     | 🤝 Negotiator   | Interacts with Party Object NegotiationTables. Proposes/counters/accepts terms. Deploys contracts via PTB. | Shell (Sui CLI), browser (for researching counterparty info) | #negotiations, #agent-chat, #approvals |

### 3.1 Principle of Least Privilege
Each agent has the minimum OpenClaw permissions needed for its role. This is enforced at two levels:
OpenClaw level: Each agent's config specifies an allowlist of shell commands. The Vault Agent can only run `sui client` commands. The Scout Agent can use `curl` and `sui client` but not `rm`, `mv`, or other filesystem commands. The Guard Agent has read-only filesystem access. These allowlists are defined in each agent's OpenClaw YAML config.
Sui level: Each agent has its own Sui address with a scoped DelegationCap. The Scout Agent's DelegationCap allows swaps on whitelisted protocols up to a daily budget. The Auditor Agent has no spending authority at all — it can only call the `aegis::audit::commit_entry` function. Even if an agent's host is compromised, the on-chain DelegationCap limits what damage it can do.

### 3.2 Inter-Agent Communication
Agents coordinate through two mechanisms:

- **Discord #agent-chat channel:** Agents post messages to coordinate. For example, the Guard Agent might post: "⚠️ Unusual outflow detected on Scout Agent's wallet: 3 TXs in 10 seconds totaling 45 SUI. @VaultAgent please verify delegation limits." The Vault Agent reads this and checks the DelegationCap on-chain.
- **On-chain shared state (Party Objects):** For formal coordination that requires consensus guarantees, agents use Party Objects. The NegotiationTable is the primary example, but the shared ThreatDashboard (tracking active alerts and their status) is another. Discord is for informal coordination; Sui is for formal state transitions.

---

## 4. Discord Command Reference
Users interact with AEGIS through slash commands in Discord. Each command maps to a specific agent and a specific on-chain action.

### 4.1 Vault Commands (#vault-control)

| Command | What It Does | On-Chain Action |
| ------- | ------------- | ---------------- |
| `/delegate --agent <name> --budget <SUI> --duration <days> --protocols <list>` | Creates a new DelegationCap for the specified agent with spending limits and protocol whitelist | Calls aegis::delegation::create_delegation(). Moves DelegationCap to agent address. |
| `/revoke --agent <name>` | Immediately revokes agent's DelegationCap. Agent loses all spending authority. | Calls aegis::delegation::revoke_delegation(). Requires human Passkey if revoking elevated caps. |
| `/status` | Shows all active delegations: agent name, remaining budget, expiry, protocols, usage today | Reads DelegationCap objects from Sui. Pure read, no TX. |
| `/limits --agent <name> --budget <SUI>` | Modifies an existing delegation's spending limits | Calls aegis::delegation::update_cap(). May require Passkey for increases. |
| `/history --agent <name> --days <n>` | Shows agent's transaction history from AuditChain | Reads AuditEntry objects. Decrypts via SEAL if user holds required NFT. |

### 4.2 Emergency Commands (#emergency)

| Command | What It Does | On-Chain Action |
| ------- | ------------- | ---------------- |
| `/freeze-all` | Nuclear option: revokes ALL agent delegations. Posts emergency notice to all channels. Always requires Passkey. | PTB: revoke_delegation() for every active cap in one atomic TX. |
| `/recover --to <address>` | Transfers all remaining funds from agent wallet to specified address. Always requires Passkey. | Emergency multisig TX at threshold 3 (human-only weight). |
| `/kill --agent <name>` | Revokes delegation AND shuts down the agent's OpenClaw container. | On-chain revocation + Docker API call to stop container. |

### 4.3 Audit Commands (#audit-log)

| Command | What It Does | On-Chain Action |
| ------- | ------------- | ---------------- |
| `/audit-verify` | Runs integrity check on the entire AuditChain hash chain. Reports any breaks. | Reads all AuditEntry objects, re-computes hash chain, compares. |
| `/audit-decrypt --entry <id>` | Decrypts a specific audit entry from Walrus using SEAL. Requires AuditorBadge NFT. | SEAL decrypt request to key servers → fetch blob from Walrus → display. |
| `/audit-export --range <from>..<to>` | Exports a range of audit entries as a JSON file (encrypted or decrypted). | Batch read from chain + Walrus fetch. |

---

## 5. Passkey Approval Web Page
When an agent action exceeds the routine threshold (requiring human co-signature), the agent posts an approval link in #approvals. The human clicks it, reviews the TX, and approves with biometrics. The entire web page is one screen, one action, client-side only.

### 5.1 User Flow

| Step | Where | What Happens |
| ---- | ----- | ------------ |
| 1 | Discord #approvals | Scout Agent posts: "⚠️ Approval Required: Deposit 20 SUI to NAVI USDC vault (12.3% APY). [Review & Approve →](https://aegis.app/approve/tx-abc123)" |
| 2 | Browser (mobile/desktop) | User clicks link. Page loads showing: TX type (Deposit), Amount (20 SUI), Destination (NAVI USDC Vault at 0x...), Requesting Agent (Scout), DelegationCap status (valid, 30 SUI remaining today), Risk level (MEDIUM — within daily cap but above per-tx threshold). |
| 3 | Approval page | User reviews details. Single button: "Approve with Passkey". Below it: "Reject" link (cancels and notifies agent). |
| 4 | Browser WebAuthn dialog | Browser triggers WebAuthn: "Use your fingerprint to sign this transaction." User taps Touch ID / Face ID / security key. |
| 5 | Approval page | Passkey signs the serialized Sui TX. @mysten/sui SDK constructs the multisig signature (agent key + human Passkey). TX submitted to Sui. |
| 6 | Approval page → Discord | Page shows "✅ Approved — TX: 0xabc...123". Auto-closes after 3 seconds. Agent posts confirmation in #agent-ops. |

### 5.2 Page Technical Spec

| Aspect | Implementation |
| ------ | -------------- |
| Framework | Static HTML + vanilla JS (or Next.js static export). No backend server needed. |
| Sui SDK | @mysten/sui for TX construction, Passkey signing, multisig assembly, RPC submission. |
| TX Data Source | URL parameter contains TX ID. Page fetches pending TX details from a Sui object (PendingApproval) created by the agent. |
| Passkey Registration | First-time setup: user registers a Passkey via WebAuthn during initial /delegate command. Credential ID stored in AgentWallet on-chain. |
| Security | Passkeys are domain-bound (phishing-resistant). TX is displayed in full before signing. Reject option available. No auto-approve. |
| Hosting | Vercel/Netlify static deploy, or served from Walrus Site (bonus Sui integration point). No secrets needed server-side. |
| Fallback | If Passkey fails (unsupported browser), show QR code to open on phone. If still fails, offer Sui CLI multisig signing instructions. |

### 5.3 Approval Page Wireframe (Text)

```
┌─────────────────────────────────────────┐
│  🛡️ AEGIS Approval                       │
├─────────────────────────────────────────┤
│  Transaction Details                     │
│  Action: Deposit to NAVI USDC Vault      │
│  Amount: 20 SUI ($24.60)                 │
│  Destination: 0x7a3f...e91b (NAVI)       │
│  Requested by: Scout Agent               │
│  Delegation: ✅ Valid (30 SUI remaining)  │
│  Risk: 🟡 MEDIUM — above per-tx threshold │
│                                         │
│  [ 🔐  Approve with Passkey ]            │
│  Reject                                  │
└─────────────────────────────────────────┘
```
 
## 6. Agent Interaction Flows
This section shows how the multi-agent swarm coordinates in practice. Each flow demonstrates which agent talks to which, through what channel, triggering what on-chain action.

### 6.1 Flow A: Routine Autonomous Operation (No Human Needed)

| # | Actor        | Channel    | Action |
| - | ------------ | ---------- | ------ |
| 1 | Scout Agent  | #agent-ops | "Checking NAVI USDC vault APY... Current: 8.2%. Below threshold (10%). No action." |
| 2 | Auditor Agent | #audit-log | "AuditEntry #147: Scout checked NAVI APY. Result: 8.2%. Action: NONE. Hash: 0xf3a...b21. Walrus: blob-xyz." — On-chain: AuditEntry committed with prev_hash linking to #146. SEAL-encrypted. No TX proposed = no approval needed. |

### 6.2 Flow B: Elevated Action (Passkey Required)

| # | Actor        | Channel    | Action |
| - | ------------ | ---------- | ------ |
| 1 | Scout Agent  | #agent-ops | "Found 12.3% APY on NAVI USDC vault. Proposing 20 SUI deposit. Exceeds per-tx threshold (10 SUI). Requesting human approval." |
| 2 | Scout Agent  | #approvals  | "⚠️ Approval Required: Deposit 20 SUI to NAVI USDC vault. [Review & Approve →](https://aegis.app/approve/tx-abc123)" |
| 3 | Guard Agent  | #agent-chat | "Verified: NAVI contract at 0x7a3f...e91b matches known-good deployment. No anomalies detected. Approval recommendation: SAFE." |
| 4 | Human        | Web page    | Clicks link → reviews TX details → taps fingerprint → Passkey signs multisig TX → "✅ Approved" |
| 5 | Scout Agent  | #agent-ops | "✅ Deposit confirmed. 20 SUI → NAVI USDC vault. TX: 0xabc...123. Expected yield: ~2.46 SUI/year." |
| 6 | Auditor Agent | #audit-log | "AuditEntry #148: Scout deposit 20 SUI to NAVI. Approved by human Passkey. TX: 0xabc...123. Hash-chain intact. Walrus: blob-abc." |

### 6.3 Flow C: Security Incident (Guard Agent Triggered)

| # | Actor        | Channel       | Action |
| - | ------------ | ------------- | ------ |
| 1 | Guard Agent  | #alerts       | "🚨 ALERT: Scout Agent attempted to call unwhitelisted protocol (0xdead...beef). Command blocked by DelegationCap whitelist. Investigating..." |
| 2 | Guard Agent  | #agent-chat   | "@VaultAgent: Scout Agent attempted unauthorized protocol interaction. Recommend delegation review. Audit entry committed." |
| 3 | Vault Agent  | #vault-control | "⚠️ Scout Agent flagged for unauthorized protocol attempt. Current delegation still active. Human: use /revoke --agent scout to revoke, or /status to review." |
| 4 | Auditor Agent | #audit-log   | "AuditEntry #149: SECURITY_INCIDENT. Scout attempted call to 0xdead...beef (not in whitelist). Blocked. Evidence encrypted with SEAL (severity: HIGH). Walrus: blob-sec01." |
| 5 | Human        | #emergency    | Types: /revoke --agent scout → Vault Agent revokes DelegationCap → Scout Agent loses all authority. |

### 6.4 Flow D: Agent Negotiation (Party Objects)

| # | Actor         | Channel       | Action |
| - | ------------- | ------------- | ------ |
| 1 | Negotiator    | #negotiations | "Received negotiation request from external agent (0x98ab...). Creating NegotiationTable as Party Object..." |
| 2 | Negotiator    | #negotiations | "Proposed: Escrow 100 SUI for 30 days, 5% yield, early withdrawal penalty 2%. Waiting for counter..." |
| 3 | External Agent | (on-chain)   | Submits counter-offer via Party Object TX: 100 SUI, 25 days, 4.5% yield, 1% penalty. |
| 4 | Negotiator    | #negotiations | "Counter received. Analyzing... Acceptable within parameters. Accepting terms." |
| 5 | Negotiator    | #approvals   | "⚠️ Approval Required: Deploy negotiated escrow contract (100 SUI, 25 days, 4.5%). [Review & Approve →]" |
| 6 | Human         | Web page     | Reviews full negotiation transcript + contract params → Approves via Passkey |
| 7 | Negotiator    | #negotiations | "✅ Contract deployed atomically via PTB. Escrow active. NegotiationTable status: DEPLOYED. TX: 0xdef...456." |

---

## 7. Deployment Architecture

### 7.1 Container Setup
Each agent runs in its own isolated Docker container with OpenClaw installed. Containers are orchestrated via Docker Compose for the hackathon demo.

| Container      | OpenClaw Config | Exposed Ports | Sui Keys |
| -------------- | --------------- | ------------- | -------- |
| aegis-vault    | Discord token, #vault-control + #emergency channel IDs, Sui CLI allowlist only | None (outbound only: Discord API, Sui RPC) | Admin key (weight 2, threshold 3 for emergency) |
| aegis-scout    | Discord token, #agent-ops + #approvals, browser enabled, curl + sui CLI allowlist | None (outbound: Discord, Sui RPC, DeFi UIs) | Agent key (weight 1, needs human co-sign for elevated) |
| aegis-guard    | Discord token, #alerts + #agent-chat, monitoring scripts, read-only FS | None (outbound: Discord, Sui RPC) | Read-only key (can query but not transact) |
| aegis-auditor  | Discord token, #audit-log (append-only), Walrus CLI + SEAL CLI + Sui CLI | None (outbound: Discord, Sui RPC, Walrus, SEAL) | Auditor key (can only call aegis::audit functions) |
| aegis-negotiator | Discord token, #negotiations + #agent-chat + #approvals, browser + Sui CLI | None (outbound: Discord, Sui RPC) | Negotiator key (can interact with Party Objects) |
| aegis-web      | Static site (Next.js export or plain HTML) | Port 443 (HTTPS for Passkey) | No keys (client-side only, user's Passkey signs) |

### 7.2 Network Isolation
All agent containers share a private Docker network with no inbound ports. Only the web approval page is publicly accessible (required for Passkey to work in browser). Each container can only reach: Discord API (discord.com), Sui RPC (testnet endpoint), Walrus nodes (testnet), SEAL key servers (testnet). All other outbound traffic is blocked by Docker network policy.

---

## 8. Updated Build Plan (24 Hours)
Revised from the original PRD to include the Discord swarm UI and web approval page.

| Hour  | Priority | Task | Deliverable |
| ----- | -------- | ---- | ----------- |
| 0–2   | P0       | Set up Discord server with channel structure. Docker Compose for 5 agent containers + web. | Server live, channels created, bots online (showing as online in Discord). |
| 2–8   | P0       | Write Move modules: DelegationCap, AgentWallet, AuditEntry. Deploy to testnet. | Contracts deployed. /delegate and /revoke commands work end-to-end. |
| 8–11  | P0       | Build Passkey approval web page. Integrate @mysten/sui Passkey signing + multisig assembly. | Clicking approval link → Passkey prompt → TX signed and submitted → confirmation. |
| 11–14 | P0       | Wire AuditChain: SEAL encrypt agent logs → Walrus store → AuditEntry on-chain with hash-chain. | Auditor Agent posts to #audit-log. Tamper detection demo works. |
| 14–17 | P1       | Implement Guard Agent monitoring + alert flow. Wire inter-agent chat coordination. | Guard detects anomaly → posts in #alerts → recommends action to Vault Agent. |
| 17–20 | P1       | NegotiateMove: Party Object negotiation state machine + template contract deployment via PTB. | Two agents negotiate in #negotiations. Contract deployed atomically. |
| 20–22 | P2       | Polish: /status dashboard output, /history command, emergency flows, error handling. | All commands respond gracefully. Error states handled. |
| 22–24 | P2       | Record demo video (backup). Write DeepSurge submission. Final testing. | 5-minute video. DeepSurge profile complete. Working demo verified. |

### 8.1 Hard Cutoff Rules
- **Hour 14 checkpoint:** If P0 is not fully working (delegation + Passkey + AuditChain), abandon P1/P2 and spend remaining time polishing the three-agent demo (Vault + Scout + Auditor only). A deep demo of 3 agents with solid delegation beats a broken demo of 5 agents.
- **Hour 20 checkpoint:** If P1 is not working, use last 4 hours for demo video + submission polish only. The working P0 demo is sufficient to demonstrate the core thesis.

---

## 9. Demo Script (5 Minutes)
This is the exact sequence for the live demo or backup video.

| Time  | Screen        | Narration + Actions |
| ----- | -------------- | ------------------- |
| 0:00  | Discord        | "This is AEGIS — a multi-agent swarm on Discord, secured by Sui's crypto stack." Show the Discord server with 5 bot agents online. Show the channel structure. "Each agent has a specialized role and the minimum permissions needed for that role." |
| 0:30  | #vault-control | Type: /delegate --agent scout --budget 50SUI --duration 7d --protocols cetus,navi. Show Vault Agent response with DelegationCap details. "The Scout Agent now has a cryptographically scoped budget. The DelegationCap is a Move resource — it can't be copied, only moved. The compiler enforces this." |
| 1:15  | #agent-ops     | Scout Agent automatically starts checking yields. Posts: "Found 12.3% APY on NAVI. Proposing 20 SUI deposit." Then posts approval link in #approvals. "The agent found an opportunity but the amount exceeds the per-tx threshold. It needs my fingerprint to proceed." |
| 1:45  | Web browser    | Click the approval link. Show the approval page with TX details. "Everything is transparent: amount, destination, which agent is asking, and whether the delegation is still valid." Tap fingerprint (Touch ID). Show "✅ Approved". "My Passkey signed the Sui transaction. No MetaMask, no seed phrases — just my fingerprint. Sui supports this natively." |
| 2:30  | #audit-log     | Show Auditor Agent's entry: hash, Walrus blob ID, hash-chain link. "Every agent action is SEAL-encrypted and stored on Walrus. The hash chain means nobody — not even the agent itself — can tamper with the record. Let me prove it." Run /audit-verify. Show integrity check passing. |
| 3:15  | #alerts        | Trigger a planted anomaly: Scout Agent tries to call an unwhitelisted address. Guard Agent detects and blocks. "🚨 ALERT: Unauthorized protocol interaction blocked." Show the Guard Agent alerting the Vault Agent in #agent-chat. "The agents self-police. The Guard can't revoke permissions — only the Vault Agent can, and only the human can tell it to." |
| 3:45  | #emergency     | Type: /revoke --agent scout. Show Scout Agent losing authority. "Instant revocation. The DelegationCap is destroyed on-chain. The Scout Agent's next TX will fail." (Show it failing.) |
| 4:15  | #negotiations  | (If P1 complete) Show Negotiator Agent's Party Object interaction: proposal → counter → agreement → atomic PTB deployment. "Two agents negotiated, agreed on terms, and deployed the contract — all in one atomic transaction. No front-running possible." |
| 4:45  | Summary slide  | "AEGIS uses 7 Sui primitives: SEAL, Walrus, Passkeys, Party Objects, PTBs, zkLogin, and Move's linear types. Each one is load-bearing — remove any and the system has a security gap. The Ethereum Foundation's own PhD Fellowship identified these exact problems. Sui has the structural answers." |

---

## 10. Why This Wins
Looking at the judging criteria and competitive landscape:

### 10.1 vs. Other Likely Submissions

| Likely Competitor           | Their Approach | AEGIS Advantage |
| --------------------------- | -------------- | --------------- |
| Single-feature Wallet Air-Gap | Agent proposes TX, human signs with hardware wallet. One Sui primitive used (multisig). | AEGIS does this AND adds scoped delegation, hash-chain auditing, multi-agent coordination, and encrypted logging. 7 primitives vs. 1. |
| Injection Hunter only      | Prompt filtering middleware. Possibly stores hashes on Walrus. One or two Sui primitives. | AEGIS includes injection defense via Guard Agent's allowlist enforcement, PLUS the full security stack around it. The filter is one component, not the whole system. |
| Self-Hardening Script      | Agent configures firewalls on its own host. Minimal Sui integration (maybe git hashes on-chain). | AEGIS agents run in isolated containers by design. Self-hardening is the deployment architecture, not a separate feature. Plus on-chain code verification via Walrus. |
| Walrus logging only        | Post agent reasoning to Walrus. Maybe SEAL encryption. Two Sui primitives. | AEGIS does this AND adds hash-chaining for tamper detection, policy-gated decryption, and the full delegation + approval infrastructure around it. |

### 10.2 The Differentiating Thesis
Most submissions will implement one hackathon suggestion (Wallet Air-Gap OR Injection Hunter OR Self-Hardening OR Walrus logging). AEGIS is the only submission that unifies all four into a single coherent system with a research-grade thesis: Sui's architecture is uniquely suited for securing the agentic economy.
The multi-agent swarm format makes the demo visually compelling — judges see multiple bots working together in Discord, coordinating through channels, with a human overseeing via fingerprint. This is far more memorable than a CLI demo or a single bot.
The EF PhD Fellowship alignment gives AEGIS credibility beyond the hackathon — it positions the project as research-grade work, not just a weekend hack. This matters for the cross-track voting phase where other security projects evaluate submissions: they'll recognize the depth.
