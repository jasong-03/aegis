module aegis::delegation {
    use sui::clock::Clock;
    use sui::event;

    // === Errors ===
    const ENotAuthorized: u64 = 0;
    const EExceedsDailyCap: u64 = 1;
    const EExceedsPerTxCap: u64 = 2;
    const EExpired: u64 = 3;
    const EActionNotAllowed: u64 = 4;
    const ETargetNotAllowed: u64 = 5;

    // === Core resource: key only — no copy, no drop ===
    // Move compiler enforces: cannot duplicate, cannot silently discard.
    // Must be explicitly consumed via revoke_delegation or transfer.
    public struct DelegationCap has key {
        id: UID,
        delegator: address,
        daily_cap: u64,
        per_tx_cap: u64,
        spent_today: u64,
        last_reset_ms: u64,
        valid_from: u64,
        valid_until: u64,
        allowed_targets: vector<address>,
        allowed_actions: vector<u8>,
    }

    // === Events ===
    public struct DelegationCreated has copy, drop {
        cap_id: ID,
        delegator: address,
        daily_cap: u64,
        per_tx_cap: u64,
        valid_until: u64,
    }

    public struct DelegationRevoked has copy, drop {
        cap_id: ID,
        delegator: address,
    }

    public struct SpendRecorded has copy, drop {
        cap_id: ID,
        amount: u64,
        spent_today: u64,
    }

    // === Create ===
    public fun create_delegation(
        daily_cap: u64,
        per_tx_cap: u64,
        duration_days: u64,
        allowed_targets: vector<address>,
        allowed_actions: vector<u8>,
        clock: &Clock,
        ctx: &mut TxContext,
    ): DelegationCap {
        let now = clock.timestamp_ms();
        let valid_until = now + (duration_days * 86_400_000);

        let cap = DelegationCap {
            id: object::new(ctx),
            delegator: ctx.sender(),
            daily_cap,
            per_tx_cap,
            spent_today: 0,
            last_reset_ms: now,
            valid_from: now,
            valid_until,
            allowed_targets,
            allowed_actions,
        };

        event::emit(DelegationCreated {
            cap_id: object::id(&cap),
            delegator: ctx.sender(),
            daily_cap,
            per_tx_cap,
            valid_until,
        });

        cap
    }

    // === Revoke (consumes the cap — linear type destroyed) ===
    public fun revoke_delegation(cap: DelegationCap, ctx: &TxContext) {
        let DelegationCap {
            id,
            delegator,
            daily_cap: _,
            per_tx_cap: _,
            spent_today: _,
            last_reset_ms: _,
            valid_from: _,
            valid_until: _,
            allowed_targets: _,
            allowed_actions: _,
        } = cap;

        assert!(ctx.sender() == delegator, ENotAuthorized);

        event::emit(DelegationRevoked {
            cap_id: id.to_inner(),
            delegator,
        });

        id.delete();
    }

    // === Authorization check (borrows cap, does not consume) ===
    public fun check_authorization(
        cap: &mut DelegationCap,
        amount: u64,
        action: u8,
        target: address,
        clock: &Clock,
    ) {
        let now = clock.timestamp_ms();

        assert!(now >= cap.valid_from && now <= cap.valid_until, EExpired);
        assert!(amount <= cap.per_tx_cap, EExceedsPerTxCap);

        // daily reset if >24h since last reset
        if (now - cap.last_reset_ms >= 86_400_000) {
            cap.spent_today = 0;
            cap.last_reset_ms = now;
        };

        assert!(cap.spent_today + amount <= cap.daily_cap, EExceedsDailyCap);

        // action whitelist (empty = all allowed)
        if (!cap.allowed_actions.is_empty()) {
            assert!(cap.allowed_actions.contains(&action), EActionNotAllowed);
        };

        // target whitelist (empty = all allowed)
        if (!cap.allowed_targets.is_empty()) {
            assert!(cap.allowed_targets.contains(&target), ETargetNotAllowed);
        };
    }

    // === Record spending (call after successful TX) ===
    public fun record_spend(cap: &mut DelegationCap, amount: u64, clock: &Clock) {
        let now = clock.timestamp_ms();

        if (now - cap.last_reset_ms >= 86_400_000) {
            cap.spent_today = 0;
            cap.last_reset_ms = now;
        };

        cap.spent_today = cap.spent_today + amount;

        event::emit(SpendRecorded {
            cap_id: object::id(cap),
            amount,
            spent_today: cap.spent_today,
        });
    }

    // === Accessors ===
    public fun delegator(cap: &DelegationCap): address { cap.delegator }
    public fun daily_cap(cap: &DelegationCap): u64 { cap.daily_cap }
    public fun per_tx_cap(cap: &DelegationCap): u64 { cap.per_tx_cap }
    public fun spent_today(cap: &DelegationCap): u64 { cap.spent_today }
    public fun valid_until(cap: &DelegationCap): u64 { cap.valid_until }
    public fun is_expired(cap: &DelegationCap, clock: &Clock): bool {
        clock.timestamp_ms() > cap.valid_until
    }
}
