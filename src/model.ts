import { z } from 'zod';

const money = z.number().finite().min(0).max(1e9);
const rate = z.number().finite().min(0).max(1);
const name = z.string().trim().min(1).max(100);
const month = z.number().int().min(0).max(59);
export const driversSchema = z.object({
  cola: rate, merit: rate, attrition: rate, hiringMultiplier: z.number().min(0).max(5),
  replacementDelay: z.number().int().min(0).max(60),
  benefitInflation: rate, pensionRate: rate, pensionCeiling: money,
  benefitFixed: money, benefitRate: rate, wcbRate: rate, wcbCeiling: money,
});
export type Drivers = z.infer<typeof driversSchema>;
export const driverLabels: Record<keyof Drivers, string> = {
  cola: 'Annual cost-of-living increase', merit: 'Annual merit increase',
  attrition: 'Annual expected attrition', hiringMultiplier: 'New-position hiring multiplier',
  replacementDelay: 'Vacancy / replacement delay', benefitInflation: 'Annual benefits inflation',
  pensionRate: 'Employer pension rate', pensionCeiling: 'Annual pension earnings ceiling',
  benefitFixed: 'Monthly benefits per person', benefitRate: 'Benefits as % of base pay',
  wcbRate: 'Employer WCB rate', wcbCeiling: 'Annual WCB earnings ceiling',
};
export const rateKeys: (keyof Drivers)[] = [
  'cola', 'merit', 'attrition', 'benefitInflation', 'pensionRate', 'benefitRate', 'wcbRate',
];
export const parameterSchema = z.object({
  year: z.number().int().min(2026).max(2100), cppRate: rate, cppExemption: money,
  ympe: money, yampe: money, cpp2Rate: rate, eiRate: rate, eiMultiplier: z.number().min(0).max(3),
  mie: money, status: z.enum(['published', 'assumed']), source: z.string().min(1).max(2000),
}).superRefine((p, ctx) => {
  if (p.yampe < p.ympe || p.ympe < p.cppExemption)
    ctx.addIssue({ code: 'custom', message: 'CPP ceilings must be ordered: exemption <= YMPE <= YAMPE.' });
});
export type Parameters = z.infer<typeof parameterSchema>;
export const cohortSchema = z.object({
  id: name, role: name, department: name, location: name,
  headcount: z.number().finite().min(0).max(100000),
  positions: z.number().finite().min(0).max(100000),
  fraction: z.number().finite().min(0.01).max(1), salary: money,
  hours: z.number().finite().min(1).max(3000),
  overtimeHours: z.number().finite().min(0).max(2000),
  overtimeMultiplier: z.number().finite().min(1).max(3),
  bonusRate: rate, allowance: money,
  annualNewPositions: z.number().finite().min(0).max(100000),
  hireStartMonth: z.number().int().min(0).max(60),
  cppEligible: z.boolean(), eiEligible: z.boolean(), pensionEligible: z.boolean(),
  ytdPensionable: money.nullable(), ytdInsurable: money.nullable(),
  ytdCpp: money.nullable(), ytdCpp2: money.nullable(), ytdEi: money.nullable(),
  ytdPension: money.nullable(), ytdWcb: money.nullable(),
  marketLow: money, marketMid: money, marketHigh: money,
  marketSource: z.string().max(1000), marketDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).superRefine((c, ctx) => {
  if (c.headcount > c.positions)
    ctx.addIssue({ code: 'custom', message: 'Headcount cannot exceed funded positions.' });
  if (c.marketLow > c.marketMid || c.marketMid > c.marketHigh)
    ctx.addIssue({ code: 'custom', message: 'Market ranges must be ordered low <= midpoint <= high.' });
});
export type Cohort = z.infer<typeof cohortSchema>;
export const scenarioSchema = z.object({
  id: name, name, description: z.string().max(500), effectiveMonth: month,
  overrides: driversSchema.partial(),
});
export type Scenario = z.infer<typeof scenarioSchema>;
export const payKeys = ['base', 'overtime', 'bonus', 'allowance'] as const;
export type PayKey = typeof payKeys[number];
const contributionFlags = z.object({
  cpp: z.boolean(), ei: z.boolean(), pension: z.boolean(), wcb: z.boolean(),
});
export const classificationSchema = z.object({
  base: contributionFlags, overtime: contributionFlags, bonus: contributionFlags, allowance: contributionFlags,
});
export const stateSchema = z.object({
  version: z.literal(1), start: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  fiscal: z.boolean(), annualBudget: money, budgetGrowth: rate,
  drivers: driversSchema,
  cohorts: z.array(cohortSchema).min(1).max(200),
  scenarios: z.array(scenarioSchema).min(1).max(20),
  parameters: z.array(parameterSchema).min(1).max(100),
  classifications: classificationSchema,
}).superRefine((s, ctx) => {
  for (const [label, rows] of [['Cohort', s.cohorts], ['Scenario', s.scenarios]] as const) {
    if (new Set(rows.map(r => r.id)).size !== rows.length)
      ctx.addIssue({ code: 'custom', message: `${label} identifiers must be unique.` });
  }
  if (new Set(s.scenarios.map(row => row.name)).size !== s.scenarios.length)
    ctx.addIssue({ code: 'custom', message: 'Scenario names must be unique for comparison and export.' });
  if (new Set(s.parameters.map(p => p.year)).size !== s.parameters.length)
    ctx.addIssue({ code: 'custom', message: 'Parameter years must be unique.' });
  if (s.scenarios[0]?.id !== 'baseline' || Object.keys(s.scenarios[0]?.overrides ?? {}).length)
    ctx.addIssue({ code: 'custom', message: 'The first scenario must be baseline with no overrides.' });
  const [year, startMonth] = s.start.split('-').map(Number);
  if (year < 2026 || year > 2095)
    ctx.addIssue({ code: 'custom', message: 'Forecast start year must be 2026-2095.' });
  if (!s.parameters.some(p => p.year <= year))
    ctx.addIssue({ code: 'custom', message: 'Provide a statutory parameter set on or before the forecast start.' });
  for (const key of payKeys) {
    if (!s.classifications[key])
      ctx.addIssue({ code: 'custom', message: `Missing earnings classification: ${key}.` });
  }
  if (startMonth !== 1) {
    const keys = ['ytdPensionable','ytdInsurable','ytdCpp','ytdCpp2','ytdEi','ytdPension','ytdWcb'] as const;
    for (const c of s.cohorts) {
      if (keys.some(k => c[k] === null))
        ctx.addIssue({ code: 'custom', message: `${c.role}: opening per-person YTD balances are required for a midyear start.` });
    }
  }
});
export type ModelState = z.infer<typeof stateSchema>;
export const costKeys = ['base', 'overtime', 'bonus', 'allowance', 'cpp', 'cpp2', 'ei', 'pension', 'benefits', 'wcb'] as const;
export type CostKey = typeof costKeys[number];
export type Costs = Record<CostKey, number>;
export const costLabels: Record<CostKey, string> = {
  base: 'Base salary', overtime: 'Overtime', bonus: 'Bonuses', allowance: 'Allowances',
  cpp: 'Employer CPP', cpp2: 'Employer CPP2', ei: 'Employer EI',
  pension: 'Pension', benefits: 'Benefits', wcb: 'WCB',
};
export function errorText(error: unknown): string {
  return error instanceof z.ZodError
    ? error.issues.map(i => `${i.path.join('.') || 'Model'}: ${i.message}`).join('\n')
    : error instanceof Error ? error.message : String(error);
}
