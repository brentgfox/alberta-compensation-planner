import { describe, expect, it } from 'vitest';
import { createDemo } from './demo';
import { forecast, statutory, emptyBalance, round, difference, sensitivity, parametersFor } from './engine';
import { costKeys, stateSchema, type ModelState, type Scenario } from './model';

function simple(): ModelState {
  const s = createDemo();
  s.start = '2026-01'; s.fiscal = false;
  s.cohorts = [{ ...s.cohorts[0], headcount: 1, positions: 1, salary: 120000, fraction: 1, overtimeHours: 0, allowance: 0, bonusRate: 0, annualNewPositions: 0 }];
  s.drivers = { cola: 0, merit: 0, attrition: 0, hiringMultiplier: 1, replacementDelay: 3, benefitInflation: 0, benefitFixed: 0, benefitRate: 0, pensionRate: 0, pensionCeiling: 0, wcbRate: 0, wcbCeiling: 0 };
  s.scenarios = [s.scenarios[0]];
  return s;
}
const run = (s: ModelState) => forecast(s, s.scenarios[0]);
describe('Statutory employer contributions', () => {
  const p = createDemo().parameters[0];
  it('charges nothing on zero earnings and respects the CPP exemption', () => {
    expect(statutory(0, 0, emptyBalance(), p)).toEqual({ cpp: 0, cpp2: 0, ei: 0 });
    expect(statutory(250, 250, emptyBalance(), p).cpp).toBe(0);
    expect(statutory(3500 / 12, 0, emptyBalance(), p).cpp).toBe(0);
  });
  it('matches independently worked monthly amounts', () => {
    const v = statutory(5000, 5000, emptyBalance(), p);
    expect(v.cpp).toBe(280.15);
    expect(v.ei).toBe(114.10);
    expect(v.cpp2).toBe(0);
  });
  it('uses only the slice crossing the CPP2 lower and upper thresholds', () => {
    const ytd = { ...emptyBalance(), pensionable: 74000 };
    expect(statutory(1000, 0, ytd, p).cpp2).toBe(16);
    expect(statutory(1000, 0, { ...ytd, pensionable: 84500 }, p).cpp2).toBe(20);
    expect(statutory(1000, 0, { ...ytd, pensionable: 85000 }, p).cpp2).toBe(0);
  });
  it('limits EI to remaining insurable earnings', () => {
    expect(statutory(0, 1000, { ...emptyBalance(), insurable: 68500 }, p).ei).toBe(9.13);
    expect(statutory(0, 1000, { ...emptyBalance(), insurable: 68900 }, p).ei).toBe(0);
  });
  it('enforces remaining annual caps and eligibility', () => {
    const ytd = { ...emptyBalance(), cpp: 4230.40, cpp2: 415.98, ei: 1572.29, pensionable: 80000 };
    expect(statutory(10000, 10000, ytd, p)).toEqual({ cpp: .05, cpp2: .02, ei: .01 });
    expect(statutory(10000, 10000, emptyBalance(), p, false, false)).toEqual({ cpp: 0, cpp2: 0, ei: 0 });
  });
  it('matches published annual employer maximums for 2026 and 2027', () => {
    const r = run(simple());
    expect(r.annual[0].cpp).toBe(4230.45); expect(r.annual[0].cpp2).toBe(416); expect(r.annual[0].ei).toBe(1572.30);
    expect(r.annual[1].cpp).toBe(4209); expect(r.annual[1].cpp2).toBe(428); expect(r.annual[1].ei).toBe(1625.57);
  });
});
describe('Monthly workforce forecast', () => {
  it('returns 60 periods with reconciled component and period totals', () => {
    const r = run(simple());
    expect(r.monthly).toHaveLength(60);
    expect(r.total).toBe(round(r.monthly.reduce((n, m) => n + m.total, 0)));
    expect(r.total).toBe(round(r.annual.reduce((n, y) => n + y.total, 0)));
    expect(r.total).toBe(round(costKeys.reduce((n, k) => n + r.costs[k], 0)));
    expect(r.annual[0].base).toBe(120000);
    expect(r.averageFte).toBe(1);
  });
  it('caps per person rather than per FTE or pooled cohort', () => {
    const s = simple(); s.cohorts[0].salary = 240000;
    const one = run(s);
    s.cohorts[0].fraction = .5; s.cohorts[0].headcount = 2; s.cohorts[0].positions = 2;
    const two = run(s);
    expect(one.annual[0].base).toBe(two.annual[0].base);
    expect(two.annual[0].cpp).toBe(one.annual[0].cpp * 2);
    expect(two.annual[0].cpp2).toBe(one.annual[0].cpp2 * 2);
    expect(two.averageFte).toBe(one.averageFte);
  });
  it('applies pay classifications independently', () => {
    const s = simple(); s.cohorts[0].salary = 24000; s.cohorts[0].allowance = 12000;
    s.classifications.allowance.cpp = false; s.classifications.allowance.ei = false;
    s.drivers.pensionRate = .1; s.drivers.wcbRate = .01;
    const y = run(s).annual[0];
    expect(y.pension).toBe(2400); expect(y.wcb).toBe(360); expect(y.ei).toBe(547.68);
  });
  it('applies pension and WCB earnings ceilings, resetting in January', () => {
    const s = simple(); s.drivers.pensionRate = .1; s.drivers.pensionCeiling = 30000;
    s.drivers.wcbRate = .01; s.drivers.wcbCeiling = 40000;
    const r = run(s);
    expect(r.annual[0].pension).toBe(3000); expect(r.annual[0].wcb).toBe(400);
    expect(r.monthly[3].pension).toBe(0); expect(r.monthly[12].pension).toBe(1000);
  });
  it('handles zero vacancy delay, delayed opening vacancies and added positions separately', () => {
    const s = simple(); s.cohorts[0].positions = 2;
    let r = run(s); expect(r.monthly[0].headcount).toBe(1); expect(r.monthly[2].headcount).toBe(1); expect(r.monthly[3].headcount).toBe(2);
    s.drivers.replacementDelay = 0; r = run(s); expect(r.monthly[0].headcount).toBe(2);
    s.cohorts[0].annualNewPositions = 12; s.cohorts[0].hireStartMonth = 6;
    r = run(s); expect(r.monthly[5].positions).toBe(2); expect(r.monthly[6].positions).toBe(3); expect(r.monthly[6].headcount).toBe(3);
  });
  it('uses per-entrant YTD so replacement hiring does not inherit caps', () => {
    const s = simple(); s.cohorts[0].salary = 1200000; s.drivers.attrition = 1; s.drivers.replacementDelay = 0;
    const r = run(s);
    expect(r.monthly[0].cpp).toBe(4230.45);
    expect(r.monthly[1].cpp).toBe(4230.45);
    expect(r.monthly[1].cpp2).toBe(416);
    expect(r.monthly[1].headcount).toBe(1);
  });
  it('keeps ongoing employees’ caps after proportional attrition', () => {
    const s = simple(); s.cohorts[0].salary = 1200000;
    s.drivers.attrition = .5; s.drivers.replacementDelay = 60;
    const r = run(s);
    expect(r.monthly[0].cpp).toBe(4230.45);
    expect(r.monthly[1].cpp).toBe(0);
    expect(r.monthly[1].headcount).toBeCloseTo(Math.pow(.5, 1 / 12));
  });
  it('does not pay empty positions and allows a no-workforce result', () => {
    const s = simple(); s.cohorts[0].headcount = 0; s.cohorts[0].positions = 0;
    const r = run(s); expect(r.total).toBe(0); expect(r.averageFte).toBe(0);
    expect(difference(0, 0)).toBeNull();
  });
  it('compounds annual salary and benefit inflation without an opening raise', () => {
    const s = simple(); s.drivers.cola = .02; s.drivers.merit = .01; s.drivers.benefitFixed = 100; s.drivers.benefitInflation = .05;
    const r = run(s); expect(r.monthly[0].base).toBe(10000); expect(r.monthly[12].base).toBe(10302);
    expect(r.monthly[12].benefits).toBe(105);
  });
  it('validates midyear opening balances and resets at calendar, not fiscal, boundary', () => {
    const s = simple(); s.start = '2026-10'; s.fiscal = true;
    expect(() => run(s)).toThrow(/YTD/);
    Object.assign(s.cohorts[0], { ytdPensionable: 90000, ytdInsurable: 68900, ytdCpp: 4230.45, ytdCpp2: 416, ytdEi: 1572.30, ytdPension: 90000, ytdWcb: 90000 });
    const r = run(s);
    expect(r.monthly[0].cpp).toBe(0); expect(r.monthly[3].cpp).toBeGreaterThan(0);
    expect(r.annual[0].period).toBe('FY 2026/27'); expect(r.annual[0].months).toBe(6);
  });
  it('reconciles partial fiscal year budgets to the five-year envelope', () => {
    const s = simple(); s.fiscal = true; s.budgetGrowth = 0; s.annualBudget = 120000;
    const r = run(s);
    expect(r.annual).toHaveLength(6); expect(r.annual[0].months).toBe(3); expect(r.annual[5].months).toBe(9);
    expect(round(r.annual.reduce((n, y) => n + y.budget, 0))).toBe(600000);
  });
  it('labels future carry-forwards and never rewrites published inputs', () => {
    const s = simple(); const before = JSON.stringify(s.parameters);
    expect(parametersFor(s, 2029).status).toBe('assumed');
    const r = run(s); expect(r.warnings).toHaveLength(3);
    expect(JSON.stringify(s.parameters)).toBe(before);
  });
});
describe('Scenario and sensitivity independence', () => {
  it('copies baseline exactly and does not mutate any input', () => {
    const s = simple(); const original = JSON.stringify(s);
    const copy: Scenario = { ...s.scenarios[0], id: 'copy', name: 'Copy' };
    expect(forecast(s, copy).total).toBe(run(s).total);
    sensitivity(s, s.scenarios[0], 'cola', 0, .05);
    expect(JSON.stringify(s)).toBe(original);
  });
  it('changes only the intended effective periods', () => {
    const s = simple();
    const alt: Scenario = { id: 'alt', name: 'Alternative', description: '', effectiveMonth: 13, overrides: { benefitFixed: 50 } };
    const a = forecast(s, alt); const b = run(s);
    expect(a.monthly[12].total).toBe(b.monthly[12].total);
    expect(a.monthly[13].total - b.monthly[13].total).toBe(50);
  });
  it('uses the same engine for sensitivity base and correctly bounds changes', () => {
    const s = simple(); s.drivers.benefitFixed = 50;
    const runs = sensitivity(s, s.scenarios[0], 'benefitFixed', 0, 100);
    expect(runs[1].total).toBe(run(s).total);
    expect(runs[2].total - runs[0].total).toBe(6000);
  });
  it('supports sensitivity with 20 saved scenarios', () => {
    const s = simple();
    for (let i = 1; i < 20; i++) s.scenarios.push({ ...s.scenarios[0], id: `s${i}`, name: `S${i}` });
    expect(sensitivity(s, s.scenarios[0], 'cola', 0, .01)).toHaveLength(3);
  });
  it('rejects duplicate scenario names, bad workforce and malformed classifications', () => {
    const s = simple(); s.scenarios.push({ ...s.scenarios[0], id: 'duplicate' });
    expect(stateSchema.safeParse(s).success).toBe(false);
    expect(stateSchema.safeParse({ ...simple(), cohorts: [{ ...simple().cohorts[0], headcount: 10, positions: 1 }] }).success).toBe(false);
    expect(stateSchema.safeParse({ ...simple(), classifications: {} }).success).toBe(false);
  });
});
