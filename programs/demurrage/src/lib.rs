//! Demurrage: cap a perp borrow bill with a pm-AMM group market that settles itself.
//!
//! No instruction here moves user funds. The program is the pm-AMM authority (a PDA), creates the
//! group and its band legs by CPI, and resolves the group by CPI from an index it reads on chain.
use anchor_lang::prelude::*;

pub mod index;
use index::{band_of, index_now, realized_bps, CurveState};

declare_program!(pm_amm);
use pm_amm::cpi as pmc;
use pm_amm::cpi::accounts as pma;

declare_id!("Ava95K86GA1W7MgLYApB78TrsGQSXbhEd1XKs39hu5VC");

pub const AUTH_SEED: &[u8] = b"auth";
pub const CONFIG_SEED: &[u8] = b"config";
pub const WINDOW_SEED: &[u8] = b"window";
pub const MIRROR_SEED: &[u8] = b"mirror";

/// Jupiter Perpetuals program.
pub const JUPITER_PERPS: Pubkey = pubkey!("PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu");
const CUSTODY_DISC: [u8; 8] = [0x01, 0xb8, 0x30, 0x51, 0x5d, 0x83, 0x3f, 0x91];
// Byte offsets inside a Jupiter `Custody` account (checked against the on-chain IDL layout).
const CUSTODY_MIN_LEN: usize = 1117;
const OFF_OWNED: usize = 222;
const OFF_LOCKED: usize = 230;
const OFF_CUM: usize = 262;
const OFF_LAST_UPDATE: usize = 278;
const OFF_JUMP: usize = 352;

pub const MAX_LEGS: usize = 8;
pub const MIN_DURATION: i64 = 330;
pub const MAX_DURATION: i64 = 60 * 60 * 24 * 31;
pub const MIN_AUTHORITY_LAMPORTS: u64 = 15_000_000;
pub const MAX_MIRROR_AGE: i64 = 1_800;
pub const MODE_JUPITER: u8 = 0;
pub const MODE_MIRROR: u8 = 1;

#[program]
pub mod demurrage {
    use super::*;

    pub fn init_config(ctx: Context<InitConfig>, mode: u8, recorder: Pubkey, allowlist: [Pubkey; 5]) -> Result<()> {
        require!(mode == MODE_JUPITER || mode == MODE_MIRROR, DemErr::BadMode);
        let c = &mut ctx.accounts.config;
        c.admin = ctx.accounts.admin.key();
        c.mode = mode;
        c.recorder = recorder;
        c.allowlist = allowlist;
        c.paused = false;
        c.window_count = 0;
        c.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn fund_authority(ctx: Context<FundAuthority>, lamports: u64) -> Result<()> {
        require!(!ctx.accounts.config.paused, DemErr::Paused);
        anchor_lang::system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.payer.to_account_info(),
                    to: ctx.accounts.authority.to_account_info(),
                },
            ),
            lamports,
        )
    }

    pub fn open_window(
        ctx: Context<OpenWindow>,
        window_id: u64,
        group_id: u64,
        duration: i64,
        band_edges: Vec<u32>,
        name: String,
    ) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        require!(!cfg.paused, DemErr::Paused);
        require!(window_id == cfg.window_count, DemErr::BadWindowId);
        require!((MIN_DURATION..=MAX_DURATION).contains(&duration), DemErr::BadDuration);
        let n = band_edges.len();
        require!((1..MAX_LEGS).contains(&n), DemErr::BadEdges);
        require!(band_edges.windows(2).all(|w| w[0] < w[1]) && band_edges[0] > 0, DemErr::BadEdges);
        require!(ctx.accounts.authority.lamports() >= MIN_AUTHORITY_LAMPORTS, DemErr::AuthorityUnderfunded);

        let now = Clock::get()?.unix_timestamp;
        let (custody_key, i_start) = read_index(cfg, &ctx.accounts.index_account, now)?;
        let leg_count = (n + 1) as u8;
        let end_ts = now.checked_add(duration).ok_or(DemErr::Math)?;

        let bump = ctx.bumps.authority;
        let seeds: &[&[&[u8]]] = &[&[AUTH_SEED, &[bump]]];
        pmc::initialize_group_market(
            CpiContext::new_with_signer(
                ctx.accounts.pm_amm_program.to_account_info(),
                pma::InitializeGroupMarket {
                    authority: ctx.accounts.authority.to_account_info(),
                    group_market: ctx.accounts.group_market.to_account_info(),
                    system_program: ctx.accounts.system_program.to_account_info(),
                },
                seeds,
            ),
            group_id,
            end_ts,
            name,
            leg_count,
        )?;

        let w = &mut ctx.accounts.window;
        w.window_id = window_id;
        w.group_id = group_id;
        w.custody = custody_key;
        w.index_account = ctx.accounts.index_account.key();
        w.collateral_mint = ctx.accounts.collateral_mint.key();
        w.group = ctx.accounts.group_market.key();
        w.opener = ctx.accounts.opener.key();
        w.start_ts = now;
        w.end_ts = end_ts;
        w.i_start = i_start;
        w.leg_count = leg_count;
        w.edges = [0u32; 7];
        w.edges[..n].copy_from_slice(&band_edges);
        w.legs = [Pubkey::default(); 8];
        w.legs_attached = 0;
        w.settled = false;
        w.t_settle = 0;
        w.i_end = 0;
        w.realized_bps = 0;
        w.winning_leg = u8::MAX;
        w.bump = ctx.bumps.window;
        cfg.window_count = cfg.window_count.checked_add(1).ok_or(DemErr::Math)?;
        emit!(Opened { window_id, group: w.group, custody: w.custody, start_ts: now, end_ts, i_start, leg_count });
        Ok(())
    }

    pub fn add_leg(ctx: Context<AddLeg>, window_id: u64, leg_index: u8, market_id: u64) -> Result<()> {
        let bump = ctx.bumps.authority;
        let w = &mut ctx.accounts.window;
        require!(w.window_id == window_id, DemErr::BadWindowId);
        require!(!w.settled, DemErr::AlreadySettled);
        require!(leg_index < w.leg_count, DemErr::BadLegIndex);
        require!(w.legs[leg_index as usize] == Pubkey::default(), DemErr::LegExists);
        require_keys_eq!(ctx.accounts.group_market.key(), w.group, DemErr::GroupMismatch);
        require_keys_eq!(ctx.accounts.collateral_mint.key(), w.collateral_mint, DemErr::MintMismatch);

        let price = (10_000u32 / w.leg_count as u32) as u16;
        let name = format!("Demurrage w{} band {}", w.window_id, leg_index);
        let seeds: &[&[&[u8]]] = &[&[AUTH_SEED, &[bump]]];
        pmc::initialize_market(
            CpiContext::new_with_signer(
                ctx.accounts.pm_amm_program.to_account_info(),
                pma::InitializeMarket {
                    authority: ctx.accounts.authority.to_account_info(),
                    market: ctx.accounts.market.to_account_info(),
                    collateral_mint: ctx.accounts.collateral_mint.to_account_info(),
                    yes_mint: ctx.accounts.yes_mint.to_account_info(),
                    no_mint: ctx.accounts.no_mint.to_account_info(),
                    vault: ctx.accounts.vault.to_account_info(),
                    yes_metadata: ctx.accounts.yes_metadata.to_account_info(),
                    no_metadata: ctx.accounts.no_metadata.to_account_info(),
                    token_metadata_program: ctx.accounts.token_metadata_program.to_account_info(),
                    system_program: ctx.accounts.system_program.to_account_info(),
                    token_program: ctx.accounts.token_program.to_account_info(),
                    rent: ctx.accounts.rent.to_account_info(),
                },
                seeds,
            ),
            market_id,
            w.end_ts,
            name,
            price,
        )?;
        pmc::attach_leg_to_group(
            CpiContext::new_with_signer(
                ctx.accounts.pm_amm_program.to_account_info(),
                pma::AttachLegToGroup {
                    authority: ctx.accounts.authority.to_account_info(),
                    group_market: ctx.accounts.group_market.to_account_info(),
                    market: ctx.accounts.market.to_account_info(),
                },
                seeds,
            ),
            leg_index,
        )?;
        w.legs[leg_index as usize] = ctx.accounts.market.key();
        w.legs_attached += 1;
        Ok(())
    }

    /// Anyone, after `end_ts`. Reads the index again, picks the band, resolves the group by CPI.
    pub fn settle(ctx: Context<Settle>, window_id: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let bump = ctx.bumps.authority;
        let w = &mut ctx.accounts.window;
        require!(w.window_id == window_id, DemErr::BadWindowId);
        require!(!w.settled, DemErr::AlreadySettled);
        require!(now >= w.end_ts, DemErr::NotExpired);
        require!(w.legs_attached == w.leg_count, DemErr::LegsIncomplete);
        require_keys_eq!(ctx.accounts.index_account.key(), w.index_account, DemErr::IndexMismatch);
        require_keys_eq!(ctx.accounts.group_market.key(), w.group, DemErr::GroupMismatch);

        let (_, i_end) = read_index(&ctx.accounts.config, &ctx.accounts.index_account, now)?;
        require!(i_end >= w.i_start, DemErr::IndexWentBackwards);
        let r = realized_bps(w.i_start, i_end, w.start_ts, now).ok_or(DemErr::Math)?;
        let leg = band_of(r, &w.edges[..(w.leg_count as usize - 1)]);

        let seeds: &[&[&[u8]]] = &[&[AUTH_SEED, &[bump]]];
        pmc::resolve_group(
            CpiContext::new_with_signer(
                ctx.accounts.pm_amm_program.to_account_info(),
                pma::ResolveGroup {
                    authority: ctx.accounts.authority.to_account_info(),
                    group_market: ctx.accounts.group_market.to_account_info(),
                },
                seeds,
            ),
            leg,
        )?;
        w.settled = true;
        w.t_settle = now;
        w.i_end = i_end;
        w.realized_bps = r;
        w.winning_leg = leg;
        emit!(Settled { window_id, i_start: w.i_start, i_end, t_start: w.start_ts, t_settle: now, realized_bps: r, winning_leg: leg });
        Ok(())
    }

    /// Convenience wrapper: resolve one leg after the group is resolved. pm-AMM itself allows anyone.
    pub fn cascade(ctx: Context<Cascade>, window_id: u64, leg_index: u8) -> Result<()> {
        let w = &ctx.accounts.window;
        require!(w.window_id == window_id, DemErr::BadWindowId);
        require!(w.settled, DemErr::NotSettled);
        require_keys_eq!(ctx.accounts.group_market.key(), w.group, DemErr::GroupMismatch);
        pmc::resolve_group_leg(
            CpiContext::new(
                ctx.accounts.pm_amm_program.to_account_info(),
                pma::ResolveGroupLeg {
                    group_market: ctx.accounts.group_market.to_account_info(),
                    market: ctx.accounts.market.to_account_info(),
                },
            ),
            leg_index,
        )
    }

    /// Devnet rehearsal only. The recorder copies a mainnet custody snapshot.
    #[allow(clippy::too_many_arguments)]
    pub fn mirror_update(ctx: Context<MirrorUpdate>, custody: Pubkey, snap: MirrorSnap) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(cfg.mode == MODE_MIRROR, DemErr::MirrorDisabled);
        require_keys_eq!(ctx.accounts.recorder.key(), cfg.recorder, DemErr::NotRecorder);
        require!(cfg.allowlist.contains(&custody), DemErr::CustodyNotAllowed);
        let m = &mut ctx.accounts.mirror;
        if m.custody != Pubkey::default() {
            require!(snap.source_slot > m.source_slot, DemErr::StaleMirror);
            require!(snap.cumulative >= m.cumulative, DemErr::IndexWentBackwards);
        }
        m.custody = custody;
        m.cumulative = snap.cumulative;
        m.last_update = snap.last_update;
        m.owned = snap.owned;
        m.locked = snap.locked;
        m.min_bps = snap.min_bps;
        m.max_bps = snap.max_bps;
        m.target_bps = snap.target_bps;
        m.target_util = snap.target_util;
        m.source_slot = snap.source_slot;
        m.source_sig = snap.source_sig;
        m.recorded_at = Clock::get()?.unix_timestamp;
        m.bump = ctx.bumps.mirror;
        Ok(())
    }

    /// Pauses `open_window` and `fund_authority` only. Settle, cascade and claims always work.
    pub fn set_paused(ctx: Context<SetPaused>, paused: bool) -> Result<()> {
        ctx.accounts.config.paused = paused;
        Ok(())
    }
}

/// Reads the index from either a Jupiter custody (mainnet mode) or an IndexMirror (rehearsal mode).
fn read_index(cfg: &Config, acc: &AccountInfo, now: i64) -> Result<(Pubkey, u128)> {
    if cfg.mode == MODE_JUPITER {
        require!(cfg.allowlist.contains(acc.key), DemErr::CustodyNotAllowed);
        require_keys_eq!(*acc.owner, JUPITER_PERPS, DemErr::WrongOwner);
        let d = acc.try_borrow_data()?;
        require!(d.len() >= CUSTODY_MIN_LEN && d[..8] == CUSTODY_DISC, DemErr::IndexUnavailable);
        let u64_at = |o: usize| u64::from_le_bytes(d[o..o + 8].try_into().unwrap());
        let st = CurveState {
            cumulative: u128::from_le_bytes(d[OFF_CUM..OFF_CUM + 16].try_into().unwrap()),
            last_update: i64::from_le_bytes(d[OFF_LAST_UPDATE..OFF_LAST_UPDATE + 8].try_into().unwrap()),
            owned: u64_at(OFF_OWNED),
            locked: u64_at(OFF_LOCKED),
            min_bps: u64_at(OFF_JUMP),
            max_bps: u64_at(OFF_JUMP + 8),
            target_bps: u64_at(OFF_JUMP + 16),
            target_util: u64_at(OFF_JUMP + 24),
        };
        let i = index_now(&st, now).ok_or(DemErr::IndexUnavailable)?;
        Ok((*acc.key, i))
    } else {
        require_keys_eq!(*acc.owner, crate::ID, DemErr::WrongOwner);
        let m = {
            let data = acc.try_borrow_data()?;
            IndexMirror::try_deserialize(&mut &data[..])?
        };
        require!(cfg.allowlist.contains(&m.custody), DemErr::CustodyNotAllowed);
        require!(now - m.recorded_at <= MAX_MIRROR_AGE, DemErr::IndexUnavailable);
        let st = CurveState {
            cumulative: m.cumulative, last_update: m.last_update, owned: m.owned, locked: m.locked,
            min_bps: m.min_bps, max_bps: m.max_bps, target_bps: m.target_bps, target_util: m.target_util,
        };
        let i = index_now(&st, now).ok_or(DemErr::IndexUnavailable)?;
        Ok((m.custody, i))
    }
}

// ---------------------------------------------------------------- accounts

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub mode: u8,
    pub recorder: Pubkey,
    pub allowlist: [Pubkey; 5],
    pub paused: bool,
    pub window_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Window {
    pub window_id: u64,
    pub group_id: u64,
    pub custody: Pubkey,
    pub index_account: Pubkey,
    pub collateral_mint: Pubkey,
    pub group: Pubkey,
    pub opener: Pubkey,
    pub start_ts: i64,
    pub end_ts: i64,
    pub i_start: u128,
    pub leg_count: u8,
    pub edges: [u32; 7],
    pub legs: [Pubkey; 8],
    pub legs_attached: u8,
    pub settled: bool,
    pub t_settle: i64,
    pub i_end: u128,
    pub realized_bps: u64,
    pub winning_leg: u8,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct IndexMirror {
    pub custody: Pubkey,
    pub cumulative: u128,
    pub last_update: i64,
    pub owned: u64,
    pub locked: u64,
    pub min_bps: u64,
    pub max_bps: u64,
    pub target_bps: u64,
    pub target_util: u64,
    pub source_slot: u64,
    pub source_sig: [u8; 64],
    pub recorded_at: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct MirrorSnap {
    pub cumulative: u128,
    pub last_update: i64,
    pub owned: u64,
    pub locked: u64,
    pub min_bps: u64,
    pub max_bps: u64,
    pub target_bps: u64,
    pub target_util: u64,
    pub source_slot: u64,
    pub source_sig: [u8; 64],
}

#[event]
pub struct Opened { pub window_id: u64, pub group: Pubkey, pub custody: Pubkey, pub start_ts: i64, pub end_ts: i64, pub i_start: u128, pub leg_count: u8 }
#[event]
pub struct Settled { pub window_id: u64, pub i_start: u128, pub i_end: u128, pub t_start: i64, pub t_settle: i64, pub realized_bps: u64, pub winning_leg: u8 }

// ---------------------------------------------------------------- contexts

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FundAuthority<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// CHECK: data-less system-owned PDA that signs pm-AMM CPIs
    #[account(mut, seeds = [AUTH_SEED], bump)]
    pub authority: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(window_id: u64)]
pub struct OpenWindow<'info> {
    #[account(mut)]
    pub opener: Signer<'info>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(init, payer = opener, space = 8 + Window::INIT_SPACE, seeds = [WINDOW_SEED, &window_id.to_le_bytes()], bump)]
    pub window: Account<'info, Window>,
    /// CHECK: data-less system-owned PDA, pm-AMM authority and rent payer
    #[account(mut, seeds = [AUTH_SEED], bump, owner = System::id())]
    pub authority: UncheckedAccount<'info>,
    /// CHECK: Jupiter custody (mainnet mode) or IndexMirror (rehearsal mode); validated in read_index
    pub index_account: UncheckedAccount<'info>,
    /// CHECK: collateral mint, checked by pm-AMM
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM
    #[account(mut)]
    pub group_market: UncheckedAccount<'info>,
    /// CHECK: pm-AMM program
    #[account(address = pm_amm::ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AddLeg<'info> {
    #[account(mut)]
    pub caller: Signer<'info>,
    #[account(mut, seeds = [WINDOW_SEED, &window.window_id.to_le_bytes()], bump = window.bump)]
    pub window: Account<'info, Window>,
    /// CHECK: data-less system-owned PDA, pm-AMM authority and rent payer
    #[account(mut, seeds = [AUTH_SEED], bump, owner = System::id())]
    pub authority: UncheckedAccount<'info>,
    /// CHECK: pm-AMM group
    #[account(mut)]
    pub group_market: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: checked by pm-AMM and against the window
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: Metaplex metadata PDA, created through pm-AMM
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: Metaplex metadata PDA, created through pm-AMM
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,
    /// CHECK: Metaplex token metadata program
    pub token_metadata_program: UncheckedAccount<'info>,
    /// CHECK: SPL token program
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: rent sysvar
    pub rent: UncheckedAccount<'info>,
    /// CHECK: pm-AMM program
    #[account(address = pm_amm::ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Settle<'info> {
    pub settler: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [WINDOW_SEED, &window.window_id.to_le_bytes()], bump = window.bump)]
    pub window: Account<'info, Window>,
    /// CHECK: data-less system-owned PDA, pm-AMM authority
    #[account(seeds = [AUTH_SEED], bump)]
    pub authority: UncheckedAccount<'info>,
    /// CHECK: pm-AMM group, checked against the window
    #[account(mut)]
    pub group_market: UncheckedAccount<'info>,
    /// CHECK: custody or mirror, checked in read_index and against the window
    pub index_account: UncheckedAccount<'info>,
    /// CHECK: pm-AMM program
    #[account(address = pm_amm::ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Cascade<'info> {
    #[account(seeds = [WINDOW_SEED, &window.window_id.to_le_bytes()], bump = window.bump)]
    pub window: Account<'info, Window>,
    /// CHECK: pm-AMM group, checked against the window
    pub group_market: UncheckedAccount<'info>,
    /// CHECK: pm-AMM leg market, checked by pm-AMM against the group
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: pm-AMM program
    #[account(address = pm_amm::ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
#[instruction(custody: Pubkey)]
pub struct MirrorUpdate<'info> {
    #[account(mut)]
    pub recorder: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(init_if_needed, payer = recorder, space = 8 + IndexMirror::INIT_SPACE, seeds = [MIRROR_SEED, custody.as_ref()], bump)]
    pub mirror: Account<'info, IndexMirror>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetPaused<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
}

#[error_code]
pub enum DemErr {
    #[msg("Window is paused for new openings")] Paused,
    #[msg("Window id must equal the next window number")] BadWindowId,
    #[msg("Duration out of range")] BadDuration,
    #[msg("Band edges must be strictly ascending, 1 to 7 values, first above zero")] BadEdges,
    #[msg("Authority PDA needs more SOL for pm-AMM rent")] AuthorityUnderfunded,
    #[msg("Custody is not on the allowlist")] CustodyNotAllowed,
    #[msg("Index account has the wrong owner")] WrongOwner,
    #[msg("Index unavailable")] IndexUnavailable,
    #[msg("Index account does not match this window")] IndexMismatch,
    #[msg("Group does not match this window")] GroupMismatch,
    #[msg("Collateral mint does not match this window")] MintMismatch,
    #[msg("Window already settled")] AlreadySettled,
    #[msg("Window not settled yet")] NotSettled,
    #[msg("Window has not expired")] NotExpired,
    #[msg("Not every band leg is attached")] LegsIncomplete,
    #[msg("Leg index out of range")] BadLegIndex,
    #[msg("Leg already exists")] LegExists,
    #[msg("Index went backwards")] IndexWentBackwards,
    #[msg("Arithmetic error")] Math,
    #[msg("Mirror updates are disabled outside rehearsal mode")] MirrorDisabled,
    #[msg("Signer is not the recorder")] NotRecorder,
    #[msg("Snapshot is not newer than the stored one")] StaleMirror,
    #[msg("Unknown mode")] BadMode,
}
