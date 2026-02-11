module aegis::wallet {
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::clock::Clock;
    use sui::event;
    use aegis::delegation::DelegationCap;

    // === Errors ===
    const ENotOwner: u64 = 0;
    const ENotAgent: u64 = 1;
    const EAlreadyApproved: u64 = 2;
    const ENotApproved: u64 = 3;
    const EFrozen: u64 = 4;

    // === AgentWallet ===
    public struct AgentWallet has key {
        id: UID,
        owner: address,
        agent: address,
        frozen: bool,
    }

    // === PendingApproval: shared object for multisig flow ===
    public struct PendingApproval has key {
        id: UID,
        wallet_id: ID,
        agent: address,
        action: u8,
        amount: u64,
        target: address,
        description: vector<u8>,
        approved: bool,
    }

    // === Events ===
    public struct WalletCreated has copy, drop {
        wallet_id: ID,
        owner: address,
        agent: address,
    }

    public struct ApprovalRequested has copy, drop {
        approval_id: ID,
        wallet_id: ID,
        agent: address,
        amount: u64,
        action: u8,
    }

    public struct ApprovalGranted has copy, drop {
        approval_id: ID,
        approver: address,
    }

    public struct TransactionExecuted has copy, drop {
        wallet_id: ID,
        agent: address,
        amount: u64,
        target: address,
    }

    public struct WalletFrozen has copy, drop {
        wallet_id: ID,
    }

    // === Create wallet — transfers to sender ===
    public fun create_wallet(
        agent: address,
        ctx: &mut TxContext,
    ) {
        let wallet = AgentWallet {
            id: object::new(ctx),
            owner: ctx.sender(),
            agent,
            frozen: false,
        };

        event::emit(WalletCreated {
            wallet_id: object::id(&wallet),
            owner: ctx.sender(),
            agent,
        });

        transfer::transfer(wallet, ctx.sender());
    }

    // === Agent proposes a transaction (creates shared PendingApproval) ===
    public fun propose_transaction(
        wallet: &AgentWallet,
        action: u8,
        amount: u64,
        target: address,
        description: vector<u8>,
        ctx: &mut TxContext,
    ) {
        assert!(!wallet.frozen, EFrozen);
        assert!(ctx.sender() == wallet.agent, ENotAgent);

        let approval = PendingApproval {
            id: object::new(ctx),
            wallet_id: object::id(wallet),
            agent: wallet.agent,
            action,
            amount,
            target,
            description,
            approved: false,
        };

        event::emit(ApprovalRequested {
            approval_id: object::id(&approval),
            wallet_id: object::id(wallet),
            agent: wallet.agent,
            amount,
            action,
        });

        transfer::share_object(approval);
    }

    // === Human approves via Passkey (owner signs this TX) ===
    public fun approve(
        approval: &mut PendingApproval,
        wallet: &AgentWallet,
        ctx: &TxContext,
    ) {
        assert!(ctx.sender() == wallet.owner, ENotOwner);
        assert!(!approval.approved, EAlreadyApproved);

        approval.approved = true;

        event::emit(ApprovalGranted {
            approval_id: object::id(approval),
            approver: ctx.sender(),
        });
    }

    // === Execute approved transaction with delegation check ===
    public fun execute_with_delegation(
        approval: &PendingApproval,
        wallet: &AgentWallet,
        cap: &mut DelegationCap,
        mut payment: Coin<SUI>,
        clock: &Clock,
        ctx: &mut TxContext,
    ): Coin<SUI> {
        assert!(!wallet.frozen, EFrozen);
        assert!(approval.approved, ENotApproved);
        assert!(ctx.sender() == wallet.agent, ENotAgent);

        // delegation authorization check
        aegis::delegation::check_authorization(
            cap,
            approval.amount,
            approval.action,
            approval.target,
            clock,
        );

        // record the spend
        aegis::delegation::record_spend(cap, approval.amount, clock);

        // split the requested amount from the payment coin
        let send_coin = coin::split(&mut payment, approval.amount, ctx);
        transfer::public_transfer(send_coin, approval.target);

        event::emit(TransactionExecuted {
            wallet_id: object::id(wallet),
            agent: wallet.agent,
            amount: approval.amount,
            target: approval.target,
        });

        payment
    }

    // === Emergency freeze (owner only) ===
    public fun emergency_freeze(
        wallet: &mut AgentWallet,
        ctx: &TxContext,
    ) {
        assert!(ctx.sender() == wallet.owner, ENotOwner);
        wallet.frozen = true;

        event::emit(WalletFrozen {
            wallet_id: object::id(wallet),
        });
    }

    // === Accessors ===
    public fun owner(wallet: &AgentWallet): address { wallet.owner }
    public fun agent(wallet: &AgentWallet): address { wallet.agent }
    public fun is_frozen(wallet: &AgentWallet): bool { wallet.frozen }
    public fun is_approved(approval: &PendingApproval): bool { approval.approved }
    public fun approval_amount(approval: &PendingApproval): u64 { approval.amount }
}
