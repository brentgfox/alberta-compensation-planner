import { type ModelState, type Cohort } from './model';

export const CPP_SOURCE = 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/canada-pension-plan-cpp/cpp-contribution-rates-maximums-exemptions.html';
export const CPP2_SOURCE = 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/calculating-deductions/making-deductions/second-additional-cpp-contribution-rates-maximums.html';
export const EI_SOURCE = 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/employment-insurance-ei/ei-premium-rates-maximums.html';

const role = (id: string, title: string, department: string, headcount: number, salary: number, fraction = 1): Cohort => ({
  id, role: title, department, location: 'Edmonton', headcount, positions: headcount + 2,
  fraction, salary, hours: 1950, overtimeHours: 24, overtimeMultiplier: 1.5,
  bonusRate: 0, allowance: 600, annualNewPositions: 1, hireStartMonth: 3,
  cppEligible: true, eiEligible: true, pensionEligible: true,
  ytdPensionable: null, ytdInsurable: null, ytdCpp: null, ytdCpp2: null, ytdEi: null,
  ytdPension: null, ytdWcb: null,
  marketLow: Math.round(salary * .85), marketMid: Math.round(salary * 1.04),
  marketHigh: Math.round(salary * 1.22),
  marketSource: 'Illustrative only - not surveyed market evidence', marketDate: '2026-12-01',
});

export function createDemo(): ModelState {
  return {
    version: 1, start: '2027-01', fiscal: true, annualBudget: 14800000, budgetGrowth: .03,
    drivers: {
      cola: .025, merit: .015, attrition: .06, hiringMultiplier: 1, replacementDelay: 3,
      benefitInflation: .045, pensionRate: .1, pensionCeiling: 0,
      benefitFixed: 375, benefitRate: .02, wcbRate: .006, wcbCeiling: 110900,
    },
    cohorts: [
      role('c1', 'Policy analyst', 'Policy & Strategy', 28, 87500),
      role('c2', 'Program advisor', 'Service Delivery', 36, 74800),
      { ...role('c3', 'Senior manager', 'Corporate Services', 10, 128000), bonusRate: .03 },
      { ...role('c4', 'Financial analyst', 'Corporate Services', 16, 91800), location: 'Calgary' },
      { ...role('c5', 'Technology specialist', 'Digital Services', 20, 104500), location: 'Calgary' },
      { ...role('c6', 'Administrative coordinator', 'Service Delivery', 18, 58500, .8), annualNewPositions: 0 },
    ],
    scenarios: [
      { id: 'baseline', name: 'Baseline', description: 'Current workforce plan and compensation assumptions.', effectiveMonth: 0, overrides: {} },
      { id: 'pressure', name: 'Compensation pressure', description: 'Higher wage settlements and benefit inflation.', effectiveMonth: 0, overrides: { cola: .045, merit: .02, benefitInflation: .07 } },
      { id: 'restraint', name: 'Hiring restraint', description: 'Slower expansion and a longer replacement window.', effectiveMonth: 0, overrides: { hiringMultiplier: .25, replacementDelay: 6 } },
    ],
    parameters: [
      { year: 2026, cppRate: .0595, cppExemption: 3500, ympe: 74600, yampe: 85000, cpp2Rate: .04, eiRate: .0163, eiMultiplier: 1.4, mie: 68900, status: 'published', source: `${CPP_SOURCE}\n${CPP2_SOURCE}\n${EI_SOURCE}` },
      { year: 2027, cppRate: .0575, cppExemption: 3500, ympe: 76700, yampe: 87400, cpp2Rate: .04, eiRate: .0164, eiMultiplier: 1.4, mie: 70800, status: 'published', source: `${CPP_SOURCE}\n${CPP2_SOURCE}\n${EI_SOURCE}` },
    ],
    classifications: {
      base: { cpp: true, ei: true, pension: true, wcb: true },
      overtime: { cpp: true, ei: true, pension: false, wcb: true },
      bonus: { cpp: true, ei: true, pension: false, wcb: true },
      allowance: { cpp: true, ei: true, pension: false, wcb: true },
    },
  };
}
