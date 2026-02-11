# AEGIS
**Autonomous Economic Guardian & Intelligent Shield**  
A Sui-Native Safety Stack for the Agentic Economy

| Field       | Value                                      |
| ----------- | ------------------------------------------ |
| Track       | Track 1: Safety & Security                 |
| Hackathon   | Sui Open — Calling All Agents (OpenClaw)   |
| Deadline    | 2026-02-11 23:00 PST (2026-02-12 07:00 UTC)|
| Prize Pool  | $1,900 USD per top-5 winner (USDC on Sui)   |
| Submission  | DeepSurge Platform                         |
| Author      | Gray — First Movers (Sui DevRel)           |
| Date        | February 10, 2026                          |

---

## 1. Executive Summary
AEGIS is a security middleware for AI agents operating on the Sui blockchain. It solves a fundamental problem: AI agents with root-level system access (OpenClaw) need cryptographic guardrails to prevent them from going rogue with users' wallets and data.
The project demonstrates that Sui's native primitives — SEAL encryption, Walrus storage, Passkeys, Party Objects, PTBs, and zkLogin — compose into a complete trust infrastructure for autonomous agents. Unlike Ethereum-based approaches that require expensive middleware (ERC-4337, Lit Protocol, external TEEs), AEGIS uses protocol-level Sui features that are cheaper, more composable, and structurally more secure.
AEGIS directly addresses three research frontiers identified by the Ethereum Foundation's PhD Fellowship 2026 — AI-powered protocol security, automated mechanism design, and verification/delegation for agents — but implements them on Sui where the architecture provides structural advantages that are impossible on the EVM.

## 2. Problem Statement

### 2.1 The Agent Trust Gap
OpenClaw gives AI agents root-level access to machines: terminal commands, browser control, file system manipulation. When these agents interact with blockchains, three critical safety gaps emerge:

| Safety Gap               | Risk                                                                 | Current State                                                |
| ------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| Hot Wallet Exposure      | Agent holds private keys; a prompt injection or bug can drain the wallet instantly | No standard middleware exists for agent-wallet separation on Sui |
| Unverifiable Agent Behavior | No way to prove what an agent actually did vs. what it claims it did | Agent logs are self-reported and trivially forgeable         |
| Blind Delegation         | Users must grant all-or-nothing access; no granular permission scoping | Sui multisig exists but no delegation framework for agents   |

### 2.2 Why This Matters for the Hackathon
The hackathon's Track 1 explicitly lists these as target ideas: Wallet Air-Gap (propose-then-sign), Injection Hunter (prompt filtering), Self-Hardening Script (auto-security), and cryptographic proof of reasoning on Walrus with SEAL encryption. AEGIS unifies all four into a single coherent system rather than addressing them as isolated features.
 
## 3. Solution Architecture
AEGIS is structured as three composable layers. Each layer maps to one EF PhD research direction and naturally requires specific Sui primitives.

| Layer         | Function                              | Sui Primitives              | EF Direction                    |
| ------------- | ------------------------------------- | ---------------------------- | ------------------------------- |
| AgentVault    | Delegation, identity, wallet safety   | Passkeys, Multisig, SEAL, zkLogin | #3: Verification & Delegation  |
| AuditChain    | Tamper-evident logging, provenance    | Walrus, SEAL, PTBs           | #1: Protocol Security           |
| NegotiateMove | Multi-agent coordination, contract generation | Party Objects, PTBs, Move    | #2: Mechanism Design            |

### 3.1 Layer 1: AgentVault — Securing Agent Delegation

#### 3.1.1 The Core Primitive: DelegationCap
The central innovation is a DelegationCap — a Move resource with `key` ability but no `copy` or `drop`. When a human delegates authority to an agent, the DelegationCap is moved (not copied) to the agent's address. Move's linear type system enforces at compile time that:
The delegator provably no longer holds the capability after transfer. The capability cannot be duplicated — there is exactly one holder at any time. The capability cannot be silently dropped — it must be explicitly consumed (used or revoked). This is a compile-time guarantee that Solidity fundamentally cannot provide. On Ethereum, delegation is a mapping entry that requires careful runtime management; bugs in this logic are a top vulnerability class (e.g., the ~$300M Parity multisig freeze).

#### 3.1.2 DelegationCap Structure (Move)
The DelegationCap encodes five constraint dimensions:

| Constraint         | Type                           | Example                                      |
| ------------------ | ------------------------------ | -------------------------------------------- |
| Spending Limit     | daily_cap: u64, per_tx_cap: u64 | Max 100 SUI/day, max 10 SUI/tx               |
| Protocol Whitelist | allowed_targets: vector<address> | Only interact with Cetus, NAVI, Scallop      |
| Time Bounds        | valid_from: u64, valid_until: u64 | Active for 7 days from creation epoch        |
| Action Types       | allowed_actions: vector<u8>   | SWAP=1, STAKE=2, TRANSFER=3                   |
| Accumulated Usage  | spent_today: u64, last_reset_epoch: u64 | Tracks usage against daily cap, auto-resets  |

#### 3.1.3 Wallet Architecture: Weighted Multisig + Passkeys
The agent wallet uses Sui's native weighted multisig with three security tiers:

| Tier      | Threshold | Signers     | Use Case                              | Auth Method                    |
| --------- | --------- | ----------- | ------------------------------------- | ------------------------------ |
| Routine   | 1         | Agent only  | Small swaps within daily cap           | Software key (or TPM-bound Passkey) |
| Elevated  | 2         | Agent + Human | Large transfers, new protocol interactions | Agent key + Human Passkey (biometric) |
| Emergency | 3         | Human only  | Freeze wallet, revoke delegation, recover funds | Human Passkey only (weight 2+) |

Why Passkeys specifically? Sui natively supports secp256r1 (the WebAuthn curve) at the protocol level. On Ethereum, P-256 signature verification costs ~300,000 gas and requires ERC-4337 smart contract wallets plus bundler infrastructure. On Sui, Passkey signatures are as cheap as any other signature — no bundlers, no paymasters, no EntryPoint contracts. This makes hardware-bound biometric authentication for agent oversight practical rather than prohibitively expensive.

#### 3.1.4 zkLogin for Organizational Control
For organizations managing agent fleets, zkLogin provides a second authentication pathway. Operators authorize agents via corporate OAuth (Google Workspace, Okta) without managing private keys. A zero-knowledge proof links their OAuth identity to a Sui address without revealing the identity on-chain. This enables privacy-preserving organizational control: a company can manage 50 agents through their existing SSO infrastructure, with each operator's real identity hidden on-chain.

---

### 3.2 Layer 2: AuditChain — Tamper-Evident Agent Logging

#### 3.2.1 The Problem with Self-Reported Logs
OpenClaw agents produce JSONL transcripts of every action: user inputs, model decisions, tool executions, and results. But these logs are stored locally — the agent (or a compromised host) can modify or delete them after the fact. For the hackathon's security track, the requirement is clear: post cryptographic proof of each step of the bot's reasoning on Walrus, with SEAL encryption for privacy.

#### 3.2.2 Architecture: Hash-Chain + Walrus + SEAL
AuditChain creates an append-only, tamper-evident log using three Sui primitives:

| Primitive | Role in AuditChain | Why It's Necessary |
| --------- | ------------------ | ------------------ |
| Walrus   | Stores the actual log data as content-addressed blobs. Each blob gets a blob_id and an on-chain availability certificate. | Content-addressing means the data cannot be altered without changing the blob_id. On-chain certificates prove the data existed at a specific time. |
| SEAL     | Encrypts log data before storing on Walrus. Decryption policy is a Move function: e.g., 'must hold AuditorBadge NFT AND incident_severity >= HIGH'. | Logs contain sensitive data (user inputs, wallet addresses, strategy details). They must be private yet verifiable. SEAL's policy-based encryption means access control is on-chain and auditable. |
| PTB      | Each log commit is a single atomic PTB: compute hash → encrypt with SEAL → store on Walrus → write AuditEntry object on-chain → emit event. All-or-nothing. | Partial commits (e.g., hash written but data not stored) would create inconsistencies. PTB atomicity ensures every log entry is complete or doesn't exist. |

#### 3.2.3 AuditEntry Structure (Move)
Each AuditEntry is a Sui object that forms a hash chain:
entry_id: unique_id, prev_hash: vector<u8> (hash of previous AuditEntry), action_hash: vector<u8> (SHA-256 of the raw action data), input_hash: vector<u8> (SHA-256 of the input that triggered this action), walrus_blob_id: vector<u8> (pointer to SEAL-encrypted full log on Walrus), timestamp: u64 (epoch), agent_address: address.
The prev_hash field creates an immutable chain: deleting or modifying any entry breaks the chain, making tampering detectable by anyone who checks the sequence. This is the same principle as a blockchain itself, but applied to agent behavior logs.

#### 3.2.4 How This Maps to EF Direction 1 (Protocol Security)
The EF's first research direction seeks AI tools for continuous monitoring of deployed systems. AuditChain provides the data infrastructure: every agent action is immutably recorded, cryptographically linked, and selectively decryptable for security analysis. A future MoveGuard AI auditor could consume AuditChain data to detect anomalous agent behavior patterns, flag potential exploits in real-time, and generate Move Prover specifications from observed behavior — turning runtime logs into formal safety guarantees.

---

### 3.3 Layer 3: NegotiateMove — Multi-Agent Coordination

#### 3.3.1 Why Party Objects Enable Something New
The EF's second research direction envisions agents that independently negotiate terms and instantiate them as executable smart contracts. Party Objects make this practical on Sui in a way that's structurally impossible on Ethereum.
A Party Object is a shared mutable object with consensus-ordered versioning. Each NegotiationTable is an independent shared object. The key insight: Sui only orders transactions that touch the same shared object. A thousand bilateral agent negotiations proceed in parallel without contending with each other, because each negotiation table is a separate object. On Ethereum, all negotiations compete for global block space and global ordering, creating artificial contention and MEV extraction opportunities.

#### 3.3.2 Negotiation State Machine
The NegotiationTable tracks a state machine:

| State    | Who Can Act     | Valid Transitions   | Sui Enforcement                              |
| -------- | ---------------- | ------------------- | -------------------------------------------- |
| OPEN     | Any registered agent | → PROPOSED       | Agent must lock escrow (Bid resource created) |
| PROPOSED | Counterparty only   | → COUNTERED or AGREED | Counter must lock own escrow               |
| AGREED   | System (automated)  | → DEPLOYED        | PTB atomically deploys generated contract     |
| TIMEOUT  | Either party        | → REFUNDED        | Bid resources returned; compiler enforces no silent drops |

The critical Move guarantee: every Bid resource placed during negotiation must be either accepted (consuming escrowed funds) or refunded (returning funds). The compiler rejects code that silently drops a Bid. This provides mechanism completeness as a language-level guarantee — every negotiation provably handles all outcomes. Solidity cannot provide this at compile time.

#### 3.3.3 Atomic Deployment via PTB
Once agents reach AGREED, the negotiation parameters instantiate a Move contract from a parameterized template library. The entire flow — negotiate → agree → generate contract → audit → deploy → execute first action — is composed as a single PTB (up to 1,024 commands). On Ethereum, deploying a negotiated contract would require multiple transactions, each front-runnable between steps. On Sui, the entire mechanism instantiation is atomic.
For the hackathon scope: contract generation uses parameterized templates (not freeform LLM generation) — an honest concession to reliability within the timeframe. The templates cover escrow, time-locked payments, and simple auctions with configurable parameters.

---

## 4. Sui Tech Stack Integration Map
Each Sui primitive serves a distinct, non-superficial purpose. None are bolted on for points — removing any one creates a measurable safety gap.

| Primitive    | What It Does in AEGIS | What Breaks Without It | Ethereum Equivalent Cost |
| ------------ | --------------------- | ---------------------- | ------------------------ |
| SEAL         | Encrypts agent logs and secrets under Move-defined policies. Only holders of specific NFTs/roles can decrypt. | Agent logs are either public (privacy leak) or locally encrypted (not verifiable by third parties). | Lit Protocol or Threshold Network: separate trust assumptions, no composability with smart contracts. |
| Walrus       | Stores SEAL-encrypted logs, agent code bundles, negotiation transcripts, generated contracts as tamper-evident blobs. | No immutable data layer; host can delete evidence after agent goes rogue. | IPFS + Filecoin: no on-chain availability certificates, no native Sui integration. |
| Passkeys     | Human-in-the-loop authentication via biometrics (Face ID, fingerprint) for elevated agent actions. | Human oversight requires seed phrases or MetaMask — high friction means humans skip approval steps. | ERC-4337 + P-256 precompile: ~300K gas per verification, requires bundler infra. |
| Party Objects | Shared negotiation tables for multi-agent coordination with consensus-ordered versioning. | Multi-agent negotiation requires a centralized coordinator or all agents compete for global ordering. | No equivalent: Ethereum's global state ordering creates artificial contention between unrelated negotiations. |
| PTBs         | Atomic composition of multi-step workflows: delegate → negotiate → audit → deploy → log. | Each step is a separate transaction; partial failures leave system in inconsistent state. | Custom router contracts, each adding gas overhead and attack surface. |
| zkLogin      | Onboard organizational operators via OAuth (Google, Okta) without exposing identity on-chain. | Operators must manage Sui wallets; organizational control requires key management infrastructure. | No native equivalent. ZK email proofs exist but are experimental and expensive. |
| Move         | Linear types enforce DelegationCap non-duplicability, Bid resource conservation, and exhaustive handling at compile time. | Delegation and mechanism safety depend on runtime checks that can be buggy (Parity freeze: ~$300M). | Solidity has no equivalent: all safety is runtime-enforced and auditor-verified. |

---

## 5. Implementation Plan (24-Hour Scope)
The scoping strategy: depth on AgentVault (most Sui-differentiated), breadth across all three layers (most impressive for judges evaluating Sui integration + creativity).

| Priority       | Time | Deliverable | Technical Details |
| -------------- | ---- | ----------- | ----------------- |
| P0: Must Ship  | 12h  | AgentVault Move contracts: DelegationCap, AgentWallet, weighted multisig integration | Move modules on testnet. Live demo: create delegation → agent proposes TX → human approves via Passkey → TX executes. Revoke delegation → agent TX fails. |
| P0: Must Ship  | 4h   | AuditChain: hash-chain logging with Walrus + SEAL | Agent action → SEAL encrypt → Walrus store → AuditEntry on-chain with prev_hash link. Demo: show tamper detection by modifying one entry. |
| P1: Should Ship | 4h  | NegotiateMove: Party Object negotiation state machine + template-based contract generation | Two agents negotiate via Party Object → agree on terms → parameterized escrow contract deployed atomically via PTB. AI reasoning can be scripted. |
| P2: Nice to Have | 2h | MoveGuard: LLM-based Move contract auditor + one Move Prover spec synthesis example | Feed generated contract to Claude API with Move-specific vulnerability prompt. Show it catching a planted capability leak. Bonus: auto-generate one spec block that the Move Prover actually verifies. |
| P2: Nice to Have | 2h | Dashboard + Demo Video | Minimal web UI or terminal dashboard showing active delegations, audit chain, negotiation state. Record backup demo video in case live demo fails. |

### 5.1 Demo Flow (5 Minutes)

| Time       | Segment   | What Happens |
| ---------- | --------- | ------------ |
| 0:00–0:30 | Problem   | Show an OpenClaw agent with full system access. Demonstrate the risk: agent can run arbitrary commands, hold wallet keys, forge logs. |
| 0:30–2:00 | AgentVault | Create DelegationCap with spending limits. Agent proposes a swap TX → human approves via fingerprint (Passkey). Agent tries to exceed daily cap → TX rejected. Human revokes delegation → agent loses all access. |
| 2:00–3:00 | AuditChain | Show agent actions being logged to Walrus with SEAL encryption. Demonstrate the hash chain: modify one log entry → chain breaks → tamper detected. Decrypt a log entry using an AuditorBadge NFT. |
| 3:00–4:00 | NegotiateMove | Two agents negotiate an escrow deal via Party Object. Terms agreed → contract generated from template → deployed atomically via PTB. Show the NegotiationTable state transitions on-chain. |
| 4:00–5:00 | Thesis    | Map AEGIS layers to all three EF PhD research directions. Key message: Sui's architecture provides structural safety guarantees that Ethereum cannot replicate — at lower cost, with better composability. |

---

## 6. Judging Criteria Alignment
The hackathon evaluates: eligibility, technical merit, creativity, and Sui integration. Here's how AEGIS scores on each:

| Criterion        | AEGIS Scoring Rationale |
| ---------------- | ----------------------- |
| Eligibility      | Built by AI agents via OpenClaw + Claude Code (Sui Stack Developer Plugin). Uses multiple Sui Stack components. Working demo on Sui testnet. Submitted to DeepSurge. |
| Technical Merit  | Three composable Move modules with compile-time safety guarantees. Hash-chain audit system with cryptographic tamper detection. Weighted multisig with hardware-bound authentication. Research-grade depth: aligns with EF PhD Fellowship research directions. |
| Creativity        | Unifies all four hackathon-suggested ideas (Wallet Air-Gap, Injection Hunter, Self-Hardening, Walrus+SEAL proofs) into one coherent system. Frames Sui as structurally superior to Ethereum for agent safety. No other submission is likely to reference EF's own research priorities as validation. |
| Sui Integration  | Meaningfully uses 7 Sui primitives: SEAL, Walrus, Passkeys, Party Objects, PTBs, zkLogin, and Move's linear types. Each serves a distinct, non-removable purpose (see Section 4). This is likely the deepest Sui integration of any submission. |

## 7. Research Positioning: Sui > Ethereum for Agent Safety
The strategic framing for judges and the broader ecosystem: the Ethereum Foundation's own PhD Fellowship identifies three critical research gaps in the agentic economy. AEGIS demonstrates that Sui's architecture already provides structural solutions to all three — not through middleware, but at the protocol level. This is the strongest possible argument for Sui's technical differentiation.

| EF Research Direction   | Ethereum Approach (Middleware) | Sui Approach (Protocol-Level) |
| ----------------------- | ------------------------------ | ----------------------------- |
| #1: AI Protocol Security | Slither, Mythril for Solidity. No formal verification at language level. AI auditors must check for reentrancy, proxy collisions, etc. | Move Prover (Z3 SMT) is built into the language. AI auditors have higher signal/noise because Move eliminates entire vulnerability classes at compile time. |
| #2: Automated Mechanism Design | Global state ordering creates contention. Deploying negotiated contracts requires multiple TXs (front-runnable). Resources can be silently dropped. | Party Objects enable parallel negotiations. PTBs make deployment atomic. Move's linear types guarantee mechanism completeness (no silent resource drops). |
| #3: Verification & Delegation | ERC-4337 + bundlers + paymasters. P-256 costs ~300K gas. Delegation is mapping-based (runtime checks only). | Native Passkeys (zero overhead). Linear-type DelegationCap (compile-time safety). Weighted multisig at protocol level. SEAL for secret management. |

---

## 8. Technical Specifications

### 8.1 Move Module Structure

| Module             | Package       | Key Functions |
| ------------------ | ------------- | ------------- |
| aegis::delegation  | aegis-vault   | create_delegation, revoke_delegation, check_authorization, spend_within_cap, update_daily_usage |
| aegis::wallet      | aegis-vault   | create_agent_wallet, propose_transaction, execute_with_delegation, emergency_freeze, recover_funds |
| aegis::audit       | aegis-chain   | commit_entry, verify_chain, get_walrus_blob, grant_auditor_badge, check_integrity |
| aegis::negotiate   | aegis-negotiate | create_table, propose_terms, counter_offer, accept_terms, deploy_contract, refund_bid, timeout_check |
| aegis::templates   | aegis-negotiate | escrow_template, auction_template, timelocked_payment_template, instantiate_from_params |

### 8.2 External Dependencies

| Dependency      | Version / Endpoint   | Purpose |
| --------------- | -------------------- | ------- |
| Sui Testnet     | sui testnet RPC      | Deploy contracts, submit TXs |
| Walrus Testnet  | walrus CLI or API    | Store/fetch encrypted blobs |
| SEAL Key Servers | Testnet SEAL service | Threshold decryption for policy-gated access |
| OpenClaw        | Latest version       | Agent runtime with Discord/terminal/browser |
| Claude API      | claude-sonnet-4-5-20250929 | MoveGuard contract analysis (P2 feature) |
| Sui SDK (TS)    | @mysten/sui latest   | Passkey integration, TX construction |

### 8.3 Risk Mitigation

| Risk                        | Impact                          | Mitigation |
| --------------------------- | ------------------------------- | ---------- |
| SEAL testnet instability    | Cannot demo encrypted log decryption | Fallback: use local AES encryption with key stored in Move object, explaining SEAL would replace this in production |
| Walrus testnet downtime     | Cannot store/fetch audit blobs  | Fallback: use local file storage with Walrus blob ID simulation; show pre-recorded Walrus interaction |
| Passkey browser compat      | WebAuthn may not work in demo browser | Fallback: use Sui CLI multisig signing; explain Passkey would replace this for UX |
| Party Objects not on testnet | Cannot demo shared negotiation | Fallback: use Sui shared objects (existing feature) as the coordination layer; explain Party Objects as the production upgrade |
| Scope creep (3 layers too much) | Nothing works well           | Hard cutoff: if P0 isn't done by hour 16, abandon P1/P2 and polish the delegation demo only. A deep demo of one layer beats a shallow demo of three. |

---

## 9. Honest Limitations & Research Frontiers
Judges respect honesty about what a hackathon prototype can and cannot do. AEGIS is transparent about its boundaries:

| Limitation                              | Why It Exists | Research Path Forward |
| --------------------------------------- | ------------- | --------------------- |
| No runtime code integrity without TEEs  | A malicious host can verify correct code hash, then execute different code. AEGIS detects this post-hoc via audit chains but cannot prevent it. | Integrate Intel TDX or ARM CCA attestation. SEAL releases secrets only to attested enclaves. Transforms detection → prevention. |
| Template-based contract generation, not freeform | LLM-generated Move code is unreliable in 24 hours. Parameterized templates are safer. | Fine-tune LLM on Move corpus (Sui Framework, Aptos Framework). Combine with Move Prover verification loop for safety. |
| AI auditor uses prompt engineering, not trained model | No Move-specific training data for ML models exists. LLM with domain prompt is the best available approach. | Collect labeled vulnerability dataset from MoveBit/OtterSec/Zellic audit reports. Train specialized model. |
| Negotiation AI is scripted/cached       | Reliable multi-turn agent negotiation is a research problem, not a hackathon deliverable. | Implement proper agent frameworks (AutoGen, CrewAI) with Move-aware negotiation strategies. |

---

## 10. Conclusion
AEGIS is not three separate features stitched together. It is one thesis — that Sui's architecture is uniquely suited for securing autonomous economic agents — demonstrated through three complementary lenses that happen to align with the Ethereum Foundation's own research priorities.
The competitive moat is architectural: Sui's primitives aren't bolted-on middleware but protocol-level building blocks that compose into a coherent trust infrastructure. SEAL + Walrus + on-chain commitments create verifiable provenance. Passkeys + multisig + Move's linear types create hardware-bound delegation with compile-time safety. Party Objects + PTBs create parallel, atomic multi-agent coordination.
The fact that Sui can answer the Ethereum Foundation's own research questions better than Ethereum itself is the strongest possible argument for the Sui ecosystem's technical differentiation.
Build the delegation framework deep. Demonstrate the other layers convincingly. Let the architecture speak for itself.

