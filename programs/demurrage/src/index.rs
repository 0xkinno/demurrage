//! Borrow-index math. Integer only, multiply before divide, identical to packages/core.
//!
//! Jupiter's custody holds `cumulative_interest_rate` (1e9 precision) and `last_update`.
//! Between updates it accrues at the jump-rate curve's annual rate for current utilization.

pub const SECONDS_PER_YEAR: u128 = 31_536_000;
pub const RATE_POWER: u128 = 1_000_000_000;
pub const BPS: u128 = 10_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CurveState {
    pub cumulative: u128,
    pub last_update: i64,
    pub owned: u64,
    pub locked: u64,
    pub min_bps: u64,
    pub max_bps: u64,
    pub target_bps: u64,
    /// 1e9 precision
    pub target_util: u64,
}

/// Annual rate in bps scaled by 1e9 (so no precision is lost before the final divide).
/// Returns None when `owned == 0` or the curve is malformed.
pub fn rate_bps_e9(c: &CurveState) -> Option<u128> {
    if c.owned == 0 || c.target_util == 0 || (c.target_util as u128) >= RATE_POWER {
        return None;
    }
    let u = (c.locked as u128).checked_mul(RATE_POWER)? / c.owned as u128; // 1e9
    let t = c.target_util as u128;
    let (mn, mx, tg) = (c.min_bps as u128, c.max_bps as u128, c.target_bps as u128);
    if u <= t {
        // mn + (tg - mn) * u / t
        let span = tg.checked_sub(mn)?;
        Some(mn * RATE_POWER + span.checked_mul(u)?.checked_mul(RATE_POWER)? / t)
    } else {
        let span = mx.checked_sub(tg)?;
        let over = u - t;
        Some(tg * RATE_POWER + span.checked_mul(over)?.checked_mul(RATE_POWER)? / (RATE_POWER - t))
    }
}

/// I(now) = cumulative + rate_bps * 1e9 * dt / (10_000 * SECONDS_PER_YEAR)
pub fn index_now(c: &CurveState, now: i64) -> Option<u128> {
    let rate = rate_bps_e9(c)?; // bps * 1e9
    let dt = now.checked_sub(c.last_update)?;
    let dt = if dt < 0 { 0 } else { dt as u128 };
    // pending = (rate_bps_e9 / 1e9) * 1e9 * dt / (10_000 * SPY)  = rate_bps_e9 * dt / (10_000 * SPY)
    let pending = rate.checked_mul(dt)? / (BPS * SECONDS_PER_YEAR);
    c.cumulative.checked_add(pending)
}

/// Realized annualized rate in bps, rounded down.
/// R = (I_end - I_start) * 10_000 * SPY / (1e9 * (t_end - t_start))
pub fn realized_bps(i_start: u128, i_end: u128, t_start: i64, t_end: i64) -> Option<u64> {
    if i_end < i_start || t_end <= t_start {
        return None;
    }
    let dt = (t_end - t_start) as u128;
    let r = (i_end - i_start)
        .checked_mul(BPS)?
        .checked_mul(SECONDS_PER_YEAR)?
        / (RATE_POWER.checked_mul(dt)?);
    u64::try_from(r).ok()
}

/// Half-open bands: band 0 is [0, e0), band i is [e(i-1), e(i)), last band is [e_last, inf).
pub fn band_of(r: u64, edges: &[u32]) -> u8 {
    let mut i = 0u8;
    for e in edges {
        if r >= *e as u64 {
            i += 1;
        } else {
            break;
        }
    }
    i
}

#[cfg(test)]
mod tests {
    use super::*;
    fn st() -> CurveState {
        CurveState { cumulative: 1_090_761_428, last_update: 1_000, owned: 4_812_936_484_660_012,
            locked: 361_309_986_273_304, min_bps: 1000, max_bps: 15000, target_bps: 3500, target_util: 800_000_000 }
    }
    #[test]
    fn rate_matches_float() {
        let c = st();
        let r = rate_bps_e9(&c).unwrap() as f64 / 1e9;
        let u = c.locked as f64 / c.owned as f64;
        let f = 1000.0 + (3500.0 - 1000.0) * u / 0.8;
        assert!((r - f).abs() < 1e-3, "{r} {f}");
    }
    #[test]
    fn index_accrues() {
        let c = st();
        let a = index_now(&c, 1_000).unwrap();
        let b = index_now(&c, 1_000 + 3600).unwrap();
        assert_eq!(a, c.cumulative);
        assert!(b > a);
    }
    #[test]
    fn realized_roundtrip() {
        // constant 12% annual for a year -> I rises by 0.12e9
        let r = realized_bps(0, 120_000_000, 0, 31_536_000).unwrap();
        assert_eq!(r, 1200);
    }
    #[test]
    fn bands_half_open() {
        let e = [1000u32, 2000, 4000];
        assert_eq!(band_of(0, &e), 0);
        assert_eq!(band_of(999, &e), 0);
        assert_eq!(band_of(1000, &e), 1);
        assert_eq!(band_of(3999, &e), 2);
        assert_eq!(band_of(4000, &e), 3);
        assert_eq!(band_of(u64::MAX, &e), 3);
    }
    #[test]
    fn refuses_bad() {
        let mut c = st(); c.owned = 0;
        assert!(rate_bps_e9(&c).is_none());
        assert!(realized_bps(5, 4, 0, 10).is_none());
        assert!(realized_bps(0, 5, 10, 10).is_none());
    }
    #[test]
    fn above_target_branch() {
        let mut c = st(); c.locked = c.owned * 9 / 10;
        let r = rate_bps_e9(&c).unwrap() as f64 / 1e9;
        assert!(r > 3500.0 && r < 15000.0);
    }
}
