// Launch Aperture — pure model maths for the token-radar-01 bounty.
// Deterministic, standard-library-only fitting, validation and farm economics.

export type Verdict = "FARM" | "MARGINAL" | "SKIP";

export interface FarmStep {
  step: number;
  action: string;
  costUsd: number;
  minutes: number;
}

export interface FarmPlan {
  dropUsd: number;
  netUsd: number;
  netPerHourUsd: number;
  gasUsd: number;
  hours: number;
  weeks: number;
  verdict: Verdict;
  steps: FarmStep[];
}

// The size curve is fitted by main.ts on the 128 live-token comps of the
// sealed snapshot (OLS of log market cap on log TVL). These are the fitted
// values the snapshot gives; main.ts recomputes them and must agree.
export const SIZE_CURVE_INTERCEPT = 6.964566512435219;
export const SIZE_CURVE_SLOPE = 0.5222655485140031;

// Full-sample fit on the sealed snapshot; main.ts independently refits and checks.
export const ODDS_MEANS = [
  7.702070502697378,
  0.9635704337252157,
  1.2855786156483924,
  -0.3551114775725594,
  0.14907651715039577
];
export const ODDS_SCALES = [
  0.785123612633641,
  0.4482740450947773,
  0.8376306580040118,
  0.3291993484441043,
  0.35616387967437513
];
export const ODDS_WEIGHTS = [
  0.25884906941776475,
  0.16511575745498303,
  0.6857720105405831,
  0.2701355208741256,
  -0.13498934876341875,
  0.6190644943842805
];
export const ODDS_CATEGORY_INTERCEPTS = {
  "AI Agents": 0.3637821343594303,
  "Algo-Stables": 0.19444680257962355,
  "Anchor BTC": -0.08027847284172719,
  "Basis Trading": 0.6700403570509311,
  "Bridge": -0.43437579965662315,
  "CDP": -0.13244072470602994,
  "CDP Manager": -0.22285403167359275,
  "CEX": -1.867266824807039,
  "Canonical Bridge": -0.5239114939355624,
  "CeDeFi": -0.28462993419823107,
  "Chain": -0.5640506950481554,
  "Collateral Management": 0.2506456616238917,
  "Collateral Markets": -0.2695415746071407,
  "Cross Chain Bridge": 0.37278229389025763,
  "Crypto Card Issuer": -0.08122865147294372,
  "DOR": 0.1805355556957295,
  "Decentralized AI": 0.3042300504029234,
  "Decentralized BTC": -0.2285711709816416,
  "Derivatives": 0.12050915724681299,
  "Dexs": 0.9921449800884947,
  "Dual-Token Stablecoin": -0.13805489650031746,
  "Farm": -0.12114167694478306,
  "Governance Incentives": 0.031515182957674956,
  "Indexes": 0.13286502940207534,
  "Insurance": -0.05396252357873199,
  "Interest Rate Derivatives": -0.16597351213768707,
  "Launchpad": 0.5410960473989361,
  "Lending": 1.0009572589952218,
  "Leveraged Farming": 0.3522565202381514,
  "Liquid Restaking": 0.1366642427877022,
  "Liquid Staking": -0.24449666768191095,
  "Liquidity Manager": -0.01270536782008954,
  "NFT Marketplace": 0.14124592611277176,
  "OTC Marketplace": -0.15402163204582225,
  "Onchain Capital Allocator": -0.66712140171019,
  "Options": 0.5229826435050429,
  "Options Vault": -0.19808164066715853,
  "Payments": -0.13438037500483754,
  "Prediction Market": -0.2117652150222462,
  "Privacy": 0.22445701432077692,
  "RWA": 0.15866611992644702,
  "Reserve Currency": 0.13772791166041182,
  "Restaked BTC": -0.21748487620741735,
  "Restaking": 0.2995942903717255,
  "Risk Curators": -1.085516481180195,
  "Stablecoin Issuer": 0.23860900262144782,
  "Stablecoin Wrapper": -0.25619917990296465,
  "Staking Pool": -0.16547349683108842,
  "Synthetics": 0.46612400947354443,
  "Token Locker": 0.4449662008707688,
  "Uncollateralized Lending": -0.12890476794163408,
  "Yield": 0.38961440056036384,
  "Yield Aggregator": -0.024025707741147973
};
export const ODDS_CATEGORY_PENALTY = 2;
export const ODDS_FEATURE_PENALTY = 2;

export const DROP_SHARE = 0.075;
export const FARMERS = 2000;
export const DEPOSIT_USD = 100;
export const GAS_USD = 28;
export const HOURS = 2.25;
export const WEEKS = 12;
export const FARM_THRESHOLD_PER_HOUR = 100;

export function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

export function sigmoid(z: number): number {
  const c = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-c));
}

/** Market cap the size curve predicts for a protocol of this TVL. */
export function curveUsd(tvlUsd: number, intercept = SIZE_CURVE_INTERCEPT, slope = SIZE_CURVE_SLOPE): number {
  if (!tvlUsd || tvlUsd <= 0) return 0;
  return Math.exp(intercept + slope * Math.log(tvlUsd));
}

/** Implied launch value: what the curve says the token would be worth, times the odds it launches. */
export function impliedUsd(tvlUsd: number, odds: number): number {
  return curveUsd(tvlUsd) * odds;
}

/** Costed 10-step farm route for a $100 pro-rata deposit. Gas and time sum to GAS_USD and HOURS. */
export function farmSteps(name: string, chain: string): FarmStep[] {
  return [
    { step: 1, action: `Open the ${name} row and confirm the chain list`, costUsd: 0, minutes: 5 },
    { step: 2, action: `Bridge funds to ${chain}`, costUsd: 4, minutes: 15 },
    { step: 3, action: `Swap to the deposit asset on ${chain}`, costUsd: 3, minutes: 10 },
    { step: 4, action: `Deposit $${DEPOSIT_USD} into ${name}`, costUsd: 6, minutes: 10 },
    { step: 5, action: `Turn on the points or rewards toggle`, costUsd: 0, minutes: 5 },
    { step: 6, action: `Stake or lock the receipt token`, costUsd: 5, minutes: 10 },
    { step: 7, action: `Set a week-6 reminder to check the position`, costUsd: 0, minutes: 5 },
    { step: 8, action: `Top up the position if TVL keeps growing`, costUsd: 4, minutes: 15 },
    { step: 9, action: `Claim weekly points and keep the deposit live`, costUsd: 3, minutes: 20 },
    { step: 10, action: `Exit at week ${WEEKS} and claim the drop`, costUsd: 3, minutes: 40 },
  ];
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.action} Cost: $${step.costUsd}. Time: ${step.minutes} min.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** Farm economics for one protocol: the 7.5% drop pool split 2,000 ways, pro-rata to $100. */
export function farmPlan(name: string, chain: string, implied: number): FarmPlan {
  const dropUsd = (implied * DROP_SHARE) / FARMERS;
  const netUsd = dropUsd - GAS_USD;
  const netPerHourUsd = netUsd / HOURS;
  const verdict: Verdict =
    netPerHourUsd >= FARM_THRESHOLD_PER_HOUR
      ? "FARM"
      : netPerHourUsd >= 0
        ? "MARGINAL"
        : "SKIP";
  return {
    dropUsd,
    netUsd,
    netPerHourUsd,
    gasUsd: GAS_USD,
    hours: HOURS,
    weeks: WEEKS,
    verdict,
    steps: farmSteps(name, chain),
  };
}

/** Ordinary least squares of y on x. Returns [intercept, slope]. */
export function ols(xs: number[], ys: number[]): [number, number] {
  const n = xs.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) * (xs[i] - mx);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  return [my - slope * mx, slope];
}

/** Median of a numeric array (a copy is sorted; the input is untouched). */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** p-th percentile (linear interpolation) of a numeric array. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const idx = (p / 100) * (s.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

/** Multiplicative miss of a prediction: max(actual, predicted) / min(...). Always >= 1. */
export function missFactor(actual: number, predicted: number): number {
  if (actual <= 0 || predicted <= 0) return 0;
  return Math.max(actual, predicted) / Math.min(actual, predicted);
}

/** Brier score of probability forecasts against 0/1 outcomes. Lower is better. */
export function brierScore(probs: number[], outcomes: number[]): number {
  if (probs.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < probs.length; i++) {
    const d = probs[i] - outcomes[i];
    total += d * d;
  }
  return total / probs.length;
}

export interface OddsProtocol {
  category: string; tvl_usd: number | null; listed_at: string | null;
  chains: string[]; change_7d: number | null; symbol: string | null;
}
export interface OddsModel {
  means: number[]; scales: number[]; weights: number[];
  categoryIntercepts: Record<string, number>;
  categoryPenalty: number; featurePenalty: number;
}
export function rawOddsFeatures(p: OddsProtocol): number[] {
  const years = p.listed_at === null ? 1 : Math.max(0,
    (Date.parse('2026-11-14T00:00:00Z') - Date.parse(p.listed_at)) / 86400000 / 365);
  return [Math.log10(Math.max(1, p.tvl_usd ?? 1)), Math.log1p(years),
    Math.log1p(p.chains.length), clamp(p.change_7d ?? 0, -0.5, 0.5),
    p.listed_at === null ? 1 : 0];
}
// Pivoted Gaussian elimination of the positive-definite Newton system.
function solve(matrix: number[][], rhs: number[]): number[] {
  const a = matrix.map((r, i) => [...r, rhs[i]]), n = rhs.length;
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[pivot][k])) pivot = i;
    [a[k], a[pivot]] = [a[pivot], a[k]];
    if (Math.abs(a[k][k]) < 1e-14) throw new Error('Singular Newton system');
    for (let i = k + 1; i < n; i++) {
      const f = a[i][k] / a[k][k];
      for (let j = k; j <= n; j++) a[i][j] -= f * a[k][j];
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let v = a[i][n];
    for (let j = i + 1; j < n; j++) v -= a[i][j] * x[j];
    x[i] = v / a[i][i];
  }
  return x;
}
export function fitOdds(rows: OddsProtocol[], categoryPenalty = ODDS_CATEGORY_PENALTY, featurePenalty = ODDS_FEATURE_PENALTY): OddsModel {
  const raw = rows.map(rawOddsFeatures);
  const means = Array.from({length: 5}, (_, j) => raw.reduce((s, x) => s + x[j], 0) / rows.length);
  const scales = means.map((m, j) => Math.sqrt(raw.reduce((s, x) => s + (x[j] - m) ** 2, 0) / rows.length) || 1);
  const categories = [...new Set(rows.map(p => p.category))].sort();
  const design = raw.map((x, i) => [1, ...x.map((v, j) => (v - means[j]) / scales[j]),
    ...categories.map(c => rows[i].category === c ? 1 : 0)]);
  const n = 6 + categories.length, w = Array(n).fill(0);
  const rate = rows.filter(p => p.symbol).length / rows.length;
  w[0] = Math.log(rate / (1 - rate));
  const penalties = w.map((_, j) => j === 0 ? 1e-8 : j < 6 ? featurePenalty : categoryPenalty);
  for (let it = 0; it < 60; it++) {
    const g = w.map((v, j) => penalties[j] * v);
    const h = Array.from({length: n}, (_, j) => Array.from({length: n}, (_, k) => j === k ? penalties[j] : 0));
    design.forEach((x, i) => {
      const p = sigmoid(x.reduce((s, v, j) => s + v * w[j], 0));
      const e = p - (rows[i].symbol ? 1 : 0), v = p * (1 - p);
      // Category columns are sparse; omit zero entries without changing the system.
      const active = x.map((v, j) => v === 0 ? -1 : j).filter(j => j >= 0);
      for (const j of active) {
        g[j] += e * x[j];
        for (const k of active) h[j][k] += v * x[j] * x[k];
      }
    });
    const delta = solve(h, g);
    for (let j = 0; j < n; j++) w[j] -= delta[j];
    if (Math.max(...delta.map(Math.abs)) < 1e-8) break;
  }
  return {means, scales, weights: w.slice(0, 6),
    categoryIntercepts: Object.fromEntries(categories.map((c, i) => [c, w[6 + i]])), categoryPenalty, featurePenalty};
}
export function predictOdds(model: OddsModel, p: OddsProtocol): number {
  const x = rawOddsFeatures(p);
  return sigmoid(model.weights[0] + x.reduce((s, v, j) => s +
    model.weights[j + 1] * (v - model.means[j]) / model.scales[j], 0) +
    (model.categoryIntercepts[p.category] ?? 0));
}
/** Mann–Whitney rank AUC, with half credit for tied scores. */
export function aucScore(probs: number[], outcomes: number[]): number {
  const ranked = probs.map((p, i) => ({p, y: outcomes[i]})).sort((a, b) => a.p - b.p);
  const positives = outcomes.reduce((s, y) => s + y, 0), negatives = outcomes.length - positives;
  if (!positives || !negatives) throw new Error('AUC requires both outcomes');
  let ranks = 0;
  for (let i = 0; i < ranked.length;) {
    let end = i + 1;
    while (end < ranked.length && ranked[end].p === ranked[i].p) end++;
    const rank = (i + 1 + end) / 2;
    for (let j = i; j < end; j++) ranks += ranked[j].y * rank;
    i = end;
  }
  return (ranks - positives * (positives + 1) / 2) / (positives * negatives);
}
export function shuffled<T>(items: T[], seed: number): T[] {
  const out = [...items]; let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export interface OddsValidation { brier: number; auc: number; constant_baseline_brier: number; constant_baseline_auc: number; n_test: number; }
function validation(probs: number[], outcomes: number[], constants: number[]): OddsValidation {
  return {brier: brierScore(probs, outcomes), auc: aucScore(probs, outcomes),
    constant_baseline_brier: brierScore(constants, outcomes), constant_baseline_auc: 0.5, n_test: probs.length};
}
export function crossValidateOdds(rows: OddsProtocol[], categoryPenalty = ODDS_CATEGORY_PENALTY, featurePenalty = ODDS_FEATURE_PENALTY): OddsValidation {
  const order = shuffled(rows.map((_, i) => i), 11);
  const probs = Array(rows.length).fill(0), constants = [...probs];
  for (let f = 0; f < 5; f++) {
    const test = new Set(order.filter((_, i) => i % 5 === f));
    const train = rows.filter((_, i) => !test.has(i));
    const model = fitOdds(train, categoryPenalty, featurePenalty);
    const base = train.filter(p => p.symbol).length / train.length;
    for (const i of test) { probs[i] = predictOdds(model, rows[i]); constants[i] = base; }
  }
  return validation(probs, rows.map(p => p.symbol ? 1 : 0), constants);
}
export function holdoutOdds(rows: OddsProtocol[], categoryPenalty = ODDS_CATEGORY_PENALTY, featurePenalty = ODDS_FEATURE_PENALTY): OddsValidation {
  const order = shuffled(rows, 20261114), cut = Math.floor(rows.length * 0.8);
  const train = order.slice(0, cut), test = order.slice(cut);
  const model = fitOdds(train, categoryPenalty, featurePenalty), base = train.filter(p => p.symbol).length / train.length;
  return validation(test.map(p => predictOdds(model, p)), test.map(p => p.symbol ? 1 : 0), test.map(() => base));
}

/** Robust size-curve comparator: Huber IRLS, MAD scale and tuning constant 1.345. */
export function huber(xs: number[], ys: number[]): [number, number] {
  let [a, b] = ols(xs, ys);
  for (let it = 0; it < 60; it++) {
    const residuals = ys.map((y, i) => y - a - b * xs[i]);
    const center = median(residuals);
    const scale = 1.4826 * median(residuals.map(r => Math.abs(r - center))) || 1;
    const weights = residuals.map(r => Math.abs(r) <= 1.345 * scale ? 1 : 1.345 * scale / Math.abs(r));
    const sum = weights.reduce((s, w) => s + w, 0);
    const mx = xs.reduce((s, x, i) => s + weights[i] * x, 0) / sum;
    const my = ys.reduce((s, y, i) => s + weights[i] * y, 0) / sum;
    const nextB = xs.reduce((s, x, i) => s + weights[i] * (x - mx) * (ys[i] - my), 0) /
      xs.reduce((s, x, i) => s + weights[i] * (x - mx) ** 2, 0);
    const nextA = my - nextB * mx;
    const delta = Math.max(Math.abs(nextA - a), Math.abs(nextB - b));
    [a, b] = [nextA, nextB];
    if (delta < 1e-8) break;
  }
  return [a, b];
}
