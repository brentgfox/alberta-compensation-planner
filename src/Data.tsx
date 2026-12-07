import { useRef, useState } from 'react';
import { type ModelState, type Cohort, costKeys, costLabels, errorText } from './model';
import { type Forecast, difference } from './engine';
import { createDemo, CPP_SOURCE, CPP2_SOURCE, EI_SOURCE } from './demo';
import { deserialize, download, importCohorts, serialize, toCsv } from './io';
import { Action, Note, Panel, cad, number } from './ui';

type Props = { state: ModelState; update: (s: ModelState) => void; results: Map<string, Forecast>; selected: string; fail: (m: string) => void };
export function Data({ state, update, results, selected, fail }: Props) {
  const [preview, setPreview] = useState<Cohort[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const csvRef = useRef<HTMLInputElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const [restore, setRestore] = useState<ModelState | null>(null);
  async function fileRead(file: File | undefined, type: 'csv' | 'json') {
    if (!file) return;
    try {
      if (file.size > (type === 'csv' ? 2_000_000 : 10_000_000)) throw new Error('File exceeds the import size limit.');
      const text = await file.text();
      if (type === 'csv') setPreview(importCohorts(text, createDemo().cohorts[0]));
      else setRestore(deserialize(text));
    } catch (e) { fail(errorText(e)); }
  }
  function exportRows(period: 'monthly' | 'annual') {
    const r = results.get(selected)!;
    const scenarioName = state.scenarios.find(s => s.id === selected)!.name;
    download(`compensation-${period}.csv`, toCsv(r[period].map(row => ({
      scenario: scenarioName, period: row.period, includedMonths: row.months, currency: 'CAD',
      ...Object.fromEntries(costKeys.map(k => [k, row[k]])),
      total: row.total, averageFte: row.fte, averagePeople: row.headcount, averagePositions: row.positions,
      budget: row.budget, variance: row.total - row.budget,
    }))), 'text/csv;charset=utf-8');
  }
  return <>
    <Note>All calculations and saves stay in this browser on this computer. Clearing browser data removes saved models. Make JSON backups regularly. This demo contains synthetic roles, not employee records.</Note>
    <div className="two-columns">
      <Panel title="Model backup" subtitle="Portable, versioned JSON including workforce, scenarios, budgets and source notes."><div className="actions"><Action primary onClick={() => download('alberta-compensation-backup.json', serialize(state), 'application/json')}>Download backup</Action><Action onClick={() => jsonRef.current?.click()}>Restore backup</Action></div>
        <input ref={jsonRef} className="sr-only" type="file" accept=".json,application/json" aria-label="Restore JSON backup" onChange={e => { void fileRead(e.target.files?.[0], 'json'); e.target.value = ''; }}/>
        {restore && <div className="inset"><p>Replace the current model with {restore.cohorts.length} cohorts and {restore.scenarios.length} scenarios from this backup?</p><div className="actions"><Action onClick={() => setRestore(null)}>Cancel</Action><Action primary onClick={() => { update(restore); setRestore(null); }}>Confirm restore</Action></div></div>}
      </Panel>
      <Panel title="Workforce CSV" subtitle="Download the complete template first. Import previews replace all workforce cohorts."><div className="actions"><Action onClick={() => download('workforce-template.csv', toCsv(state.cohorts), 'text/csv;charset=utf-8')}>Export / template</Action><Action onClick={() => csvRef.current?.click()}>Import CSV</Action></div>
        <input ref={csvRef} className="sr-only" type="file" accept=".csv,text/csv" aria-label="Import workforce CSV" onChange={e => { void fileRead(e.target.files?.[0], 'csv'); e.target.value = ''; }}/>
        <p className="muted">Maximum 200 cohorts / 2 MB. Boolean fields use true or false. Empty YTD fields mean unknown, not zero.</p>
      </Panel>
    </div>
    {preview && <Panel title="Review workforce import" subtitle={`${preview.length} validated cohorts. No changes applied yet.`}><div className="table-scroll"><table><caption className="sr-only">CSV import preview</caption><thead><tr><th>Role</th><th>Department</th><th>People</th><th>Full-time salary</th></tr></thead><tbody>{preview.map(c => <tr key={c.id}><th>{c.role}</th><td>{c.department}</td><td>{number(c.headcount)}</td><td>{cad(c.salary)}</td></tr>)}</tbody></table></div><div className="actions"><Action onClick={() => setPreview(null)}>Cancel</Action><Action primary onClick={() => { update({ ...state, cohorts: preview }); setPreview(null); }}>Replace workforce</Action></div></Panel>}
    <Panel title="Export forecast" subtitle="Canadian dollars, unabridged numbers. Includes the selected scenario and complete cost-component detail.">
      <div className="export-grid">
        <button onClick={() => exportRows('monthly')}><strong>Monthly forecast</strong><span>60 periods · all cost components</span><em>Download CSV</em></button>
        <button onClick={() => exportRows('annual')}><strong>Annual forecast</strong><span>Calendar or fiscal reporting periods</span><em>Download CSV</em></button>
        <button onClick={() => download('scenario-comparison.csv', toCsv(state.scenarios.flatMap(s => results.get(s.id)!.annual.map(p => ({ scenario: s.name, period: p.period, includedMonths: p.months, total: p.total, currency: 'CAD', averageFte: p.fte, budget: p.budget, variance: p.total - p.budget, baselineDifference: p.total - results.get('baseline')!.annual.find(b => b.period === p.period)!.total, baselineDifferencePercent: difference(p.total, results.get('baseline')!.annual.find(b => b.period === p.period)!.total) })))), 'text/csv;charset=utf-8')}><strong>Scenario comparison</strong><span>All scenarios · annual results</span><em>Download CSV</em></button>
        <button onClick={() => download('forecast-assumptions.csv', toCsv([
          ...Object.entries(state.drivers).map(([key, value]) => ({ category: 'baselineDriver', name: key, value, note: 'Rates expressed as decimal fractions; monetary values CAD' })),
          ...state.scenarios.flatMap(s => Object.entries(s.overrides).map(([key, value]) => ({ category: s.name, name: key, value, note: `Effective month offset ${s.effectiveMonth}` }))),
          ...state.parameters.flatMap(p => Object.entries(p).map(([key, value]) => ({ category: `statutory ${p.year}`, name: key, value: String(value), note: p.status }))),
        ]), 'text/csv;charset=utf-8')}><strong>Assumptions register</strong><span>Drivers, overrides and stored statutory inputs</span><em>Download CSV</em></button>
      </div>
    </Panel>
    <Panel title="Calculation methodology" subtitle="Transparent conventions for planning, not payroll execution.">
      <div className="methodology">
        <h3>Workforce and timing</h3><p>Opening balances represent the first month. Thereafter, exits occur at the start of each month, due vacancies are filled, and expansion hires join. All remaining people receive a full month of pay. Expected monthly attrition is 1 − (1 − annual attrition)^(1/12). Exiting groups reduce proportionally; continuing groups retain their own YTD balances. Replacement delay zero permits same-month replacement. Opening vacancies use the initial delay; later edits affect only newly created vacancies.</p>
        <p>Annual new positions are spread evenly from the cohort's expansion start offset (0 = opening; 60 = outside this forecast). Hiring multiplier changes expansion only; it does not freeze replacement hiring. Positions and people are separate; fractional people are expected values, not actual staff counts.</p>
        <h3>Compensation and inflation</h3><p>Base pay is full-time annual salary × FTE per person / 12. Raises compound as (1 + COLA) × (1 + merit) each January after the opening month. Fixed benefits inflate each January. Overtime uses annual full-time salary / annual paid hours × annual overtime hours / 12 × multiplier, per person; the overtime hours are not automatically reduced for part-time work. Bonus is an evenly accrued percentage of base; allowances are annual per-person amounts accrued monthly. Paid vacation is already in salary.</p>
        <h3>Employer contributions</h3><p>CPP uses the monthly basic exemption (annual exemption / 12), the remaining per-person annual contribution cap and eligible monthly earnings. CPP2 applies only to cumulative pensionable earnings above YMPE up to YAMPE. EI uses eligible earnings up to MIE and the employer multiplier. Per-person monthly contributions are rounded to cents. Caps reset in January, never at the fiscal year boundary. Opening per-person YTD balances are mandatory for a midyear start and assumed homogeneous within each opening cohort.</p>
        <p>Pension and WCB apply user-configured rates to classified earnings, with per-person annual earnings ceilings (0 = uncapped). Fixed benefits are per person, including part-time workers, plus a percentage of base salary. The demonstration pension and WCB inputs are illustrative employer assumptions, not official Alberta plan rates. Eligibility is a user responsibility; this model does not infer age or tax treatment.</p>
        <h3>Rounding, budgets and limitations</h3><p>Round per-person monthly amounts to cents before multiplying by expected people, then round each cohort/month component to cents. Period and portfolio totals sum those rounded components. FTE and people retain precision. Annual budget grows on forecast anniversaries, is divided evenly across months, and is a portfolio envelope rather than department budgets. Annualized cost/FTE = 60-month cost / 5 / average monthly FTE.</p>
        <p>Forecasts cover exactly 60 months. Partial fiscal years are labelled and not extrapolated. Statutory years absent from the source register carry forward the latest prior inputs with visible warnings. Market ranges are user-maintained and do not adjust automatically for inflation. Deterministic scenarios are not actuarial forecasts, probability estimates, tax advice, payroll remittances or collective agreement interpretations.</p>
        <h3>Authoritative sources</h3><p>CRA tables checked December 7, 2026: <a href={CPP_SOURCE} target="_blank" rel="noreferrer">CPP rates and exemptions</a>, <a href={CPP2_SOURCE} target="_blank" rel="noreferrer">CPP2 rates and ceilings</a>, <a href={EI_SOURCE} target="_blank" rel="noreferrer">EI rates and ceilings</a>. User changes are marked as assumptions. Interface uses the <a href="https://design.alberta.ca/" target="_blank" rel="noreferrer">Government of Alberta design system</a>; this is an independent planning tool, not an official government service.</p>
        <details><summary>Cost component dictionary</summary><dl>{costKeys.map(k => <div key={k}><dt>{k}</dt><dd>{costLabels[k]} · CAD employer cost</dd></div>)}</dl></details>
      </div>
    </Panel>
    <Panel title="Reset demonstration" subtitle="Replaces the current in-memory model with the original synthetic data. Save explicitly to replace your browser save.">
      {confirmReset ? <><p className="warning-text">Download a backup first if you need to keep your changes.</p><div className="actions"><Action onClick={() => setConfirmReset(false)}>Cancel</Action><Action destructive onClick={() => { update(createDemo()); setConfirmReset(false); }}>Confirm reset to demo</Action></div></> : <Action onClick={() => setConfirmReset(true)}>Reset to demo</Action>}
    </Panel>
  </>;
}
