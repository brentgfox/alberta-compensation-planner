import {
  costKeys, payKeys, stateSchema, scenarioSchema, type Costs, type ModelState, type Scenario,
  type Drivers, type Parameters, type Cohort, type CostKey,
} from './model';

export const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const emptyCosts = (): Costs => Object.fromEntries(costKeys.map(k => [k, 0])) as Costs;
export const sumCosts = (c: Costs) => round(costKeys.reduce((n, k) => n + c[k], 0));
export const difference = (value: number, base: number) => base === 0 ? null : (value - base) / base;
export type Balance = { pensionable: number; insurable: number; cpp: number; cpp2: number; ei: number; pension: number; wcb: number };
export const emptyBalance = (): Balance => ({ pensionable: 0, insurable: 0, cpp: 0, cpp2: 0, ei: 0, pension: 0, wcb: 0 });

export function statutory(pensionable: number, insurable: number, ytd: Balance, p: Parameters, cppEligible = true, eiEligible = true) {
  const cppMax = round((p.ympe - p.cppExemption) * p.cppRate);
  const cpp2Max = round((p.yampe - p.ympe) * p.cpp2Rate);
  const cpp = cppEligible ? round(Math.min(Math.max(0, cppMax - ytd.cpp), Math.max(0, pensionable - p.cppExemption / 12) * p.cppRate)) : 0;
  const cpp2Slice = Math.max(0, Math.min(ytd.pensionable + pensionable, p.yampe) - Math.max(ytd.pensionable, p.ympe));
  const cpp2 = cppEligible ? round(Math.min(Math.max(0, cpp2Max - ytd.cpp2), cpp2Slice * p.cpp2Rate)) : 0;
  const eiMax = round(p.mie * p.eiRate * p.eiMultiplier);
  const ei = eiEligible ? round(Math.min(Math.max(0, eiMax - ytd.ei), Math.max(0, Math.min(insurable, p.mie - ytd.insurable)) * p.eiRate * p.eiMultiplier)) : 0;
  return { cpp, cpp2, ei };
}

export type MonthRow = Costs & {
  month: string; year: string; cohortId: string; department: string; role: string;
  headcount: number; fte: number; positions: number; total: number; budget: number;
};
export type Period = Costs & { period: string; total: number; fte: number; headcount: number; positions: number; budget: number; months: number };
export type Forecast = { rows: MonthRow[]; monthly: Period[]; annual: Period[]; costs: Costs; total: number; averageFte: number; warnings: string[] };
type Tranche = { people: number; ytd: Balance };
type Vacancy = { people: number; due: number };

export function parametersFor(state: ModelState, year: number): Parameters {
  const exact = state.parameters.find(p => p.year === year);
  if (exact) return exact;
  const latest = state.parameters.filter(p => p.year < year).sort((a, b) => b.year - a.year)[0];
  if (!latest) throw new Error(`No statutory parameters available for ${year}.`);
  return { ...latest, year, status: 'assumed', source: `Carried forward from ${latest.year}; not a published ${year} parameter set.\n${latest.source}` };
}

export function effectiveDrivers(state: ModelState, scenario: Scenario, m: number): Drivers {
  return m >= scenario.effectiveMonth ? { ...state.drivers, ...scenario.overrides } : state.drivers;
}

function opening(c: Cohort, january: boolean): Balance {
  if (january) return emptyBalance();
  const pairs = {
    pensionable: c.ytdPensionable, insurable: c.ytdInsurable, cpp: c.ytdCpp,
    cpp2: c.ytdCpp2, ei: c.ytdEi, pension: c.ytdPension, wcb: c.ytdWcb,
  };
  if (Object.values(pairs).some(v => v === null)) throw new Error(`${c.role}: opening YTD balances required.`);
  return pairs as Balance;
}

function aggregate(rows: MonthRow[], field: 'month' | 'year'): Period[] {
  const groups = new Map<string, { p: Period; months: Set<string> }>();
  for (const row of rows) {
    const key = row[field];
    if (!groups.has(key)) groups.set(key, { p: { ...emptyCosts(), period: key, total: 0, fte: 0, headcount: 0, positions: 0, budget: 0, months: 0 }, months: new Set() });
    const group = groups.get(key)!;
    for (const k of costKeys) group.p[k] += row[k];
    group.p.fte += row.fte; group.p.headcount += row.headcount; group.p.positions += row.positions;
    // Each cohort receives a fraction of the portfolio budget; sum it only once overall.
    group.p.budget += row.budget;
    group.months.add(row.month);
  }
  return [...groups.values()].map(({ p, months }) => {
    for (const k of costKeys) p[k] = round(p[k]);
    p.months = months.size;
    p.fte /= p.months; p.headcount /= p.months; p.positions /= p.months;
    p.total = sumCosts(p); p.budget = round(p.budget);
    return p;
  });
}

export function forecast(input: ModelState, scenarioInput: Scenario): Forecast {
  const state = stateSchema.parse(input);
  const scenario = state.scenarios.find(s => s.id === scenarioInput.id) ?? scenarioInput;
  const start = new Date(`${state.start}-01T00:00:00Z`);
  const rows: MonthRow[] = [];
  const warnings = new Set<string>();
  for (const c of state.cohorts) {
    let active: Tranche[] = [{ people: c.headcount, ytd: opening(c, start.getUTCMonth() === 0) }];
    const vacancies: Vacancy[] = [{ people: c.positions - c.headcount, due: effectiveDrivers(state, scenario, 0).replacementDelay }];
    let positions = c.positions;
    let salaryFactor = 1;
    let benefitFactor = 1;
    for (let m = 0; m < 60; m++) {
      const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1));
      const year = date.getUTCFullYear();
      const p = parametersFor(state, year);
      if (p.status === 'assumed') warnings.add(`${year}: CPP/CPP2/EI inputs are forecast assumptions (carried forward or user-entered), not verified published rates.`);
      const d = effectiveDrivers(state, scenario, m);
      if (m > 0 && date.getUTCMonth() === 0) {
        salaryFactor *= (1 + d.cola) * (1 + d.merit);
        benefitFactor *= 1 + d.benefitInflation;
        active.forEach(t => { t.ytd = emptyBalance(); });
      }
      // Opening balances are a snapshot. Subsequent months process exits, vacancies, then hiring.
      if (m > 0) {
        const monthlyExit = 1 - Math.pow(1 - d.attrition, 1 / 12);
        let exits = 0;
        for (const t of active) {
          const leaving = t.people * monthlyExit;
          exits += leaving; t.people -= leaving;
        }
        if (exits > 0) vacancies.push({ people: exits, due: m + d.replacementDelay });
      }
      for (let i = vacancies.length - 1; i >= 0; i--) {
        if (vacancies[i].due <= m) {
          if (vacancies[i].people > 0) active.push({ people: vacancies[i].people, ytd: emptyBalance() });
          vacancies.splice(i, 1);
        }
      }
      if (m >= c.hireStartMonth && c.annualNewPositions > 0) {
        const hires = c.annualNewPositions / 12 * d.hiringMultiplier;
        positions += hires;
        if (hires > 0) active.push({ people: hires, ytd: emptyBalance() });
      }
      active = active.filter(t => t.people > 1e-10);
      const costs = emptyCosts();
      const pay = {
        base: c.salary * salaryFactor * c.fraction / 12,
        overtime: c.salary * salaryFactor / c.hours * c.overtimeHours / 12 * c.overtimeMultiplier,
        bonus: c.salary * salaryFactor * c.fraction * c.bonusRate / 12,
        allowance: c.allowance / 12,
      };
      const eligible = (kind: 'cpp' | 'ei' | 'pension' | 'wcb') =>
        payKeys.reduce((n, key) => n + (state.classifications[key][kind] ? pay[key] : 0), 0);
      for (const t of active) {
        const s = statutory(eligible('cpp'), eligible('ei'), t.ytd, p, c.cppEligible, c.eiEligible);
        const capped = (earnings: number, used: number, ceiling: number) =>
          ceiling === 0 ? earnings : Math.max(0, Math.min(earnings, ceiling - used));
        const pension = c.pensionEligible ? round(capped(eligible('pension'), t.ytd.pension, d.pensionCeiling) * d.pensionRate) : 0;
        const wcb = round(capped(eligible('wcb'), t.ytd.wcb, d.wcbCeiling) * d.wcbRate);
        const perPerson: Costs = {
          ...pay, ...s, pension, wcb,
          benefits: d.benefitFixed * benefitFactor + pay.base * d.benefitRate,
        };
        for (const k of costKeys) costs[k] += round(perPerson[k]) * t.people;
        t.ytd.pensionable += eligible('cpp'); t.ytd.insurable += eligible('ei');
        t.ytd.cpp += s.cpp; t.ytd.cpp2 += s.cpp2; t.ytd.ei += s.ei;
        t.ytd.pension += eligible('pension'); t.ytd.wcb += eligible('wcb');
      }
      for (const k of costKeys) costs[k] = round(costs[k]);
      const headcount = active.reduce((n, t) => n + t.people, 0);
      const label = state.fiscal
        ? `FY ${date.getUTCMonth() < 3 ? year - 1 : year}/${String(date.getUTCMonth() < 3 ? year : year + 1).slice(-2)}`
        : String(year);
      rows.push({
        ...costs, month: date.toISOString().slice(0, 7), year: label, cohortId: c.id,
        department: c.department, role: c.role, headcount, fte: headcount * c.fraction, positions,
        total: sumCosts(costs),
        budget: state.annualBudget / 12 / state.cohorts.length * Math.pow(1 + state.budgetGrowth, Math.floor(m / 12)),
      });
    }
  }
  const monthly = aggregate(rows, 'month');
  const costs = emptyCosts();
  for (const row of rows) for (const k of costKeys) costs[k] += row[k];
  for (const k of costKeys) costs[k] = round(costs[k]);
  return {
    rows, monthly, annual: aggregate(rows, 'year'), costs, total: sumCosts(costs),
    averageFte: monthly.reduce((n, r) => n + r.fte, 0) / 60,
    warnings: [...warnings],
  };
}

export function sensitivity(state: ModelState, scenario: Scenario, driver: keyof Drivers, low: number, high: number) {
  const baseValue = { ...state.drivers, ...scenario.overrides }[driver];
  return [low, baseValue, high].map(value => {
    const s: Scenario = { ...scenario, id: '__sensitivity__', overrides: { ...scenario.overrides, [driver]: value } };
    scenarioSchema.parse(s);
    return { value, total: forecast(state, s).total };
  });
}

export function componentRows(costs: Costs): { key: CostKey; value: number }[] {
  return costKeys.map(key => ({ key, value: costs[key] }));
}
