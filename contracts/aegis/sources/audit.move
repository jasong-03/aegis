module aegis::audit {
    use sui::clock::Clock;
    use sui::event;

    // === AuditEntry: immutable on-chain log entry ===
    public struct AuditEntry has key, store {
        id: UID,
        sequence: u64,
        prev_hash: vector<u8>,
        action_hash: vector<u8>,
        input_hash: vector<u8>,
        walrus_blob_id: vector<u8>,
        agent_address: address,
        timestamp_ms: u64,
        action_type: u8,
        description: vector<u8>,
    }

    // === AuditLog: tracks the chain head ===
    public struct AuditLog has key {
        id: UID,
        owner: address,
        head_hash: vector<u8>,
        entry_count: u64,
    }

    // === Events ===
    public struct AuditEntryCommitted has copy, drop {
        entry_id: ID,
        sequence: u64,
        action_hash: vector<u8>,
        prev_hash: vector<u8>,
        walrus_blob_id: vector<u8>,
        agent_address: address,
    }

    public struct AuditLogCreated has copy, drop {
        log_id: ID,
        owner: address,
    }

    // === Create audit log (one per deployment) — transfers to sender ===
    public fun create_audit_log(ctx: &mut TxContext) {
        let log = AuditLog {
            id: object::new(ctx),
            owner: ctx.sender(),
            head_hash: vector::empty(),
            entry_count: 0,
        };

        event::emit(AuditLogCreated {
            log_id: object::id(&log),
            owner: ctx.sender(),
        });

        transfer::transfer(log, ctx.sender());
    }

    // === Commit a new entry (extends the hash chain) ===
    public fun commit_entry(
        log: &mut AuditLog,
        action_hash: vector<u8>,
        input_hash: vector<u8>,
        walrus_blob_id: vector<u8>,
        agent_address: address,
        action_type: u8,
        description: vector<u8>,
        clock: &Clock,
        ctx: &mut TxContext,
    ) {
        let prev_hash = log.head_hash;
        let sequence = log.entry_count;

        let entry = AuditEntry {
            id: object::new(ctx),
            sequence,
            prev_hash,
            action_hash,
            input_hash,
            walrus_blob_id,
            agent_address,
            timestamp_ms: clock.timestamp_ms(),
            action_type,
            description,
        };

        // update chain head
        log.head_hash = action_hash;
        log.entry_count = log.entry_count + 1;

        event::emit(AuditEntryCommitted {
            entry_id: object::id(&entry),
            sequence,
            action_hash: entry.action_hash,
            prev_hash: entry.prev_hash,
            walrus_blob_id: entry.walrus_blob_id,
            agent_address,
        });

        transfer::public_transfer(entry, ctx.sender());
    }

    // === Accessors ===
    public fun entry_sequence(entry: &AuditEntry): u64 { entry.sequence }
    public fun entry_prev_hash(entry: &AuditEntry): vector<u8> { entry.prev_hash }
    public fun entry_action_hash(entry: &AuditEntry): vector<u8> { entry.action_hash }
    public fun entry_walrus_blob_id(entry: &AuditEntry): vector<u8> { entry.walrus_blob_id }
    public fun entry_agent(entry: &AuditEntry): address { entry.agent_address }
    public fun log_head_hash(log: &AuditLog): vector<u8> { log.head_hash }
    public fun log_entry_count(log: &AuditLog): u64 { log.entry_count }
}
