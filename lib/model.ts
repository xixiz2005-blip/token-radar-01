// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures (model radar-2):
//
//   logTvl     = log10(1 + max(0, tvl_usd) / 10^LOG_BASE)                 (diminishing returns in TVL)
//   base       = BASE_MULTIPLE x LOG_SCALE x logTvl
//   growth     = clamp(change_7d, GROWTH_FLOOR, GROWTH_CAP) per cent      (change_7d unknown: 0)
//   slope      = GROWTH_WEIGHT                    when growth >= 0
//              = GROWTH_WEIGHT x DOWNSIDE_WEIGHT  when growth <  0         (losses hurt more than gains help)
//   growthMult = max(GROWTH_MIN_MULTIPLIER, 1 + (growth / 100) x slope)
//   chains     = max(1, chain count)
//   chainMult  = 1 + CHAIN_WEIGHT x min(chains - 1, CHAIN_CAP)             (breadth of distribution, capped)
//   maturity   = MATURITY_FLOOR + min(age_days, MATURITY_DAYS) / MATURITY_DAYS x MATURITY_RANGE
//                                                                         (age_days unknown: UNKNOWN_AGE_DAYS)
//   implied    = max(1, round(base x growthMult x chainMult x maturity))
//
// With the default constants a $2.75B protocol's base is about 1.4x a $0.5B one's, not 5.5x.
// The constants are the house model's, stated in the dashboard and changeable in the model sandbox. No
// protocol name is ever special-cased: the same function scores every row, and every factor it uses is
// carried on the row's model object so the page can show the breakdown and recompute it from MODEL.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  /** TVL below 10^log_base dollars contributes little: the log base's knee. */
  log_base: number;
  /** Dollars of base per decade of TVL above the knee, before base_multiple. */
  log_scale: number;
  /** How much a negative 7d change is amplified relative to a positive one. */
  downside_weight: number;
  /** The growth multiplier never falls below this. */
  growth_min_multiplier: number;
  /** Extra multiplier per chain beyond the first. */
  chain_weight: number;
  /** How many extra chains count at most. */
  chain_cap: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  log_base: 7,
  log_scale: 1_000_000_000,
  downside_weight: 2,
  growth_min_multiplier: 0.1,
  chain_weight: 0.05,
  chain_cap: 10,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    log_base: number;
    log_scale: number;
    log_tvl: number;
    base_usd: number;
    growth_weight: number;
    downside_weight: number;
    growth_slope: number;
    growth_min_multiplier: number;
    chain_count: number;
    chain_weight: number;
    chain_cap: number;
    chain_multiplier: number;
    maturity_age_days: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Every factor and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): {
  implied: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
  logTvl: number;
  base: number;
  growthSlope: number;
  chainCount: number;
  chainMult: number;
  ageForModel: number;
} {
  const age = ageDays(asOf, protocol.listed_at);

  // Growth: clamped, asymmetric (a fall is weighted downside_weight times harder than a rise), floored.
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthSlope = growthPct < 0 ? model.growth_weight * model.downside_weight : model.growth_weight;
  const growthMult = Math.max(model.growth_min_multiplier, 1 + (growthPct / 100) * growthSlope);

  // Maturity: longer without a token, closer to a launch, up to maturity_days.
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;

  // Base: log-scale in TVL, so size has diminishing returns.
  const tvl = Math.max(0, finite(protocol.tvl_usd, 0));
  const logTvl = Math.log10(1 + tvl / 10 ** model.log_base);
  const base = model.base_multiple * model.log_scale * logTvl;

  // Chain breadth: each extra chain adds chain_weight, up to chain_cap extra chains.
  const chainCount = Math.max(1, protocol.chains.length);
  const chainMult = 1 + model.chain_weight * Math.min(chainCount - 1, model.chain_cap);

  const implied = Math.max(1, Math.round(base * growthMult * chainMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age, logTvl, base, growthSlope, chainCount, chainMult, ageForModel };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);
  const scored = [...chosen.values()].map((p) => ({ p, v: impliedValue(p, snapshot.as_of, model) }));
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.v.age,
    implied_value_usd: s.v.implied,
    model: {
      base_multiple: model.base_multiple,
      growth_pct: s.v.growthPct,
      growth_multiplier: round4(s.v.growthMult),
      maturity_multiplier: round4(s.v.maturityMult),
      age_days: s.v.age,
      log_base: model.log_base,
      log_scale: model.log_scale,
      log_tvl: round4(s.v.logTvl),
      base_usd: Math.round(s.v.base),
      growth_weight: model.growth_weight,
      downside_weight: model.downside_weight,
      growth_slope: round4(s.v.growthSlope),
      growth_min_multiplier: model.growth_min_multiplier,
      chain_count: s.v.chainCount,
      chain_weight: model.chain_weight,
      chain_cap: model.chain_cap,
      chain_multiplier: round4(s.v.chainMult),
      maturity_age_days: s.v.ageForModel,
    },
    farm_steps: farmSteps(s.p, s.v.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** A second chain to come from (for bridges), or a neutral phrase. */
function sourceChainOf(p: SnapshotProtocol): string {
  return p.chains.length > 1 ? p.chains[1]! : 'another chain it supports';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** A category's farm: the setup action and the weekly action that keeps the wallet active. */
interface CategoryPlay {
  action: string;
  weekly: string;
}

/** The category's concrete play, in the words a farmer can follow. Matched on category only, never on name. */
function playFor(p: SnapshotProtocol, capital: number, chain: string): CategoryPlay {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  const half = Math.max(10, Math.round(capital / 2));
  const small = Math.max(5, Math.round(capital / 10));
  const has = (...keys: string[]): boolean => keys.some((k) => c.includes(k));

  if (has('option')) return {
    action: `Deposit $${capital} of USDC into ${n} on ${chain} and sell one covered call or cash-secured put (or enter its options vault) at the nearest weekly expiry.`,
    weekly: `Each week, after expiry, roll the position into the next weekly expiry on ${n} rather than withdrawing.`,
  };
  if (has('perp', 'derivative')) return {
    action: `Deposit $${capital} of USDC as margin on ${n} on ${chain} and open one delta-neutral pair: a $${half} long and a $${half} short on the same market at 1x.`,
    weekly: `Each week, close and reopen the 1x pair on ${n} once so it records trading volume, keeping leverage at 1x.`,
  };
  if (has('prediction')) return {
    action: `Fund $${capital} of USDC on ${n} on ${chain} and buy $${small} positions in two liquid markets that resolve within a month.`,
    weekly: `Each week, place one new $${small} position on ${n} and redeem any market that has resolved.`,
  };
  if (has('curator', 'allocator')) return {
    action: `Deposit $${capital} of USDC into ${n}'s largest stablecoin vault on ${chain} and keep the vault shares in the wallet.`,
    weekly: `Each week, check the vault's allocation on ${n} and add $${small} to it, so the position grows instead of sitting idle.`,
  };
  if (has('restak', 'staking')) return {
    action: `Stake $${capital} of ${chain}'s staking asset (or its liquid staking token) through ${n} and keep the receipt token in the wallet.`,
    weekly: `Each week, restake or compound any rewards ${n} has paid, and confirm the receipt token balance is still in the wallet.`,
  };
  if (has('bridge', 'cross chain', 'interop')) return {
    action: `Bridge $${capital} of USDC from ${sourceChainOf(p)} to ${chain} through ${n}, then bridge half of it back.`,
    weekly: `Each week, make one $${small} bridge transfer through ${n} between two chains it supports, in alternating directions.`,
  };
  if (has('lend', 'cdp', 'collateral', 'borrow', 'money market')) return {
    action: `Supply $${capital} of USDC to ${n} on ${chain}, then borrow $${Math.max(5, Math.round(capital / 4))} of a stablecoin against it (about 25% loan-to-value).`,
    weekly: `Each week, repay and re-borrow a small amount on ${n} and check the health factor stays above 2.`,
  };
  if (has('dex', 'amm', 'swap')) return {
    action: `Provide $${capital} of liquidity to ${n}'s deepest stable or blue-chip pool on ${chain} (a wide range if concentrated) and keep the LP position.`,
    weekly: `Each week, make one $${small} swap on ${n} and collect the pool's fees, keeping the LP position in place.`,
  };
  if (has('stable')) return {
    action: `Mint or deposit $${capital} of ${n}'s stablecoin on ${chain} and stake it in the protocol's own savings or yield module.`,
    weekly: `Each week, mint or redeem $${small} of ${n}'s stablecoin and leave the rest staked.`,
  };
  if (has('rwa', 'real world', 'treasur')) return {
    action: `Subscribe $${capital} of USDC to ${n}'s tokenized yield asset on ${chain} (after any KYC it requires) and hold the token.`,
    weekly: `Each week, confirm the yield has accrued on ${n} and add $${small}, or use the token as collateral where ${n} supports it.`,
  };
  if (has('insurance', 'cover')) return {
    action: `Buy $${capital} of 30-day cover from ${n} on ${chain} on a protocol you already use, or deposit $${capital} into its underwriting pool.`,
    weekly: `Each week, check the cover or pool position on ${n} and renew or top up before it lapses.`,
  };
  if (has('ai', 'agent')) return {
    action: `Fund $${capital} on ${n} on ${chain} and deploy or subscribe to one agent with a spend limit of $${half}.`,
    weekly: `Each week, run at least one task or trade through your ${n} agent and review its spend against the limit.`,
  };
  if (has('launchpad')) return {
    action: `Deposit $${capital} of USDC or the required staking asset on ${n} on ${chain} to qualify for its allocation tier.`,
    weekly: `Each week, commit $${small} to one sale or raffle on ${n} and check which tier the wallet sits in.`,
  };
  if (has('payment')) return {
    action: `Fund $${capital} of USDC into ${n} on ${chain} and make one real payment or transfer of $${small} through it.`,
    weekly: `Each week, send one $${small} payment through ${n} to a second wallet you control.`,
  };
  if (has('yield', 'farm', 'vault', 'aggregator')) return {
    action: `Deposit $${capital} of USDC into ${n}'s largest stablecoin vault on ${chain} and keep the vault shares.`,
    weekly: `Each week, add $${small} to the ${n} vault or compound its rewards, without withdrawing.`,
  };
  return {
    action: `Deposit $${capital} of USDC into ${n}'s main product on ${chain} and keep the position open.`,
    weekly: `Each week, make one qualifying action on ${n} (a deposit, a swap, a vote or a claim of earned yield).`,
  };
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const play = playFor(p, capital, chain);
  return [
    { text: `Use a fresh wallet on ${chain} that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: play.action, cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: play.weekly, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before any token launches, open ${p.name}'s own points, rewards or eligibility page (reached from its official site, never from a DM, reply or ad) and confirm the wallet's activity is counted. Never pay a fee, send funds or sign an unlimited approval to "check" or "claim": a real claim costs only gas.`, cost: 'no fee to check, and never pay to claim', time: '5 minutes a week' },
    { text: `When a claim opens, claim only from the link ${p.name} publishes on its own site, and only then decide whether to withdraw.`, cost: 'gas for the claim only', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return { rank: row.rank, slug: row.slug, name: row.name, category: row.category, chains: row.chains, tvl_usd: row.tvl_usd, change_7d: row.change_7d, mcap_usd: row.mcap_usd, listed_at: row.listed_at, age_days: row.age_days, implied_value_usd: row.implied_value_usd, growth_multiplier: row.model.growth_multiplier, maturity_multiplier: row.model.maturity_multiplier };
}

/** Everything the dashboard needs, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model, model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length, board_size: board.length, early_size: early, live_size: live.length, rows: board.map(radarRow), live };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return { slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null, chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [], tvl_usd: p.tvl_usd, change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null, mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null, listed_at: typeof p.listed_at === 'string' ? p.listed_at : null, gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null, symbol: typeof p.symbol === 'string' ? p.symbol : null };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
