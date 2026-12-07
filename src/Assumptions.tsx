import { useState } from 'react';
import { type ModelState, type Drivers, driverLabels, payKeys, type Parameters } from './model';
import { parametersFor } from './engine';
import { Action, DriverField, Field, Note, Panel, number } from './ui';

type Props = { state: ModelState; update: (next: ModelState) => void };
export function Assumptions({ state, update }: Props) {
  const [parameterYear, setParameterYear] = useState(Number(state.start.slice(0, 4)));
  const [parameterDraft, setParameterDraft] = useState<Parameters | null>(null);
  const changeDriver = (key: keyof Drivers, value: number) => update({ ...state, drivers: { ...state.drivers, [key]: value } });
  const groups: { title: string; subtitle: string; keys: (keyof Drivers)[] }[] = [
    { title: 'Salary & workforce', subtitle: 'Recurring wage increases apply each January after the opening month.', keys: ['cola', 'merit', 'attrition', 'hiringMultiplier', 'replacementDelay'] },
    { title: 'Benefits & employer pension', subtitle: 'Illustrative employer assumptions, not a prescribed public-service pension plan.', keys: ['benefitFixed', 'benefitRate', 'benefitInflation', 'pensionRate', 'pensionCeiling'] },
    { title: 'Workers’ compensation', subtitle: 'User-maintained rate and ceiling; the demo is not an official WCB assessment.', keys: ['wcbRate', 'wcbCeiling'] },
  ];
  const p = parametersFor(state, parameterYear);
  const parameterFields: { key: keyof Parameters; label: string; rate?: boolean }[] = [
    { key: 'cppRate', label: 'CPP employer rate', rate: true }, { key: 'cppExemption', label: 'Annual basic exemption' },
    { key: 'ympe', label: 'CPP earnings ceiling (YMPE)' }, { key: 'yampe', label: 'CPP2 earnings ceiling (YAMPE)' },
    { key: 'cpp2Rate', label: 'CPP2 employer rate', rate: true }, { key: 'eiRate', label: 'EI employee rate', rate: true },
    { key: 'eiMultiplier', label: 'EI employer multiplier' }, { key: 'mie', label: 'EI insurable earnings ceiling' },
  ];
  return <>
    <Panel title="Forecast settings" subtitle="A consistent 60-month horizon. Fiscal reporting does not change calendar-year statutory caps.">
      <div className="form-grid">
        <Field label="Forecast start" type="month" value={state.start} onChange={v => update({ ...state, start: v })}/>
        <div className="field"><label htmlFor="reporting-year">Reporting year</label><select id="reporting-year" value={state.fiscal ? 'fiscal' : 'calendar'} onChange={e => update({ ...state, fiscal: e.target.value === 'fiscal' })}><option value="fiscal">Alberta fiscal · April to March</option><option value="calendar">Calendar · January to December</option></select></div>
        <Field label="Opening annual budget (CAD)" type="number" min={0} value={state.annualBudget} onChange={v => update({ ...state, annualBudget: Number(v) })}/>
        <Field label="Annual budget growth" type="number" suffix="%" min={0} max={100} value={state.budgetGrowth * 100} onChange={v => update({ ...state, budgetGrowth: Number(v) / 100 })}/>
      </div><Note>Budget grows on forecast anniversaries, allocated evenly by month. Partial fiscal years show only included months; the five-year envelope is unchanged.</Note>
    </Panel>
    {groups.map(g => <Panel key={g.title} title={g.title} subtitle={g.subtitle}><div className="form-grid">{g.keys.map(key => <DriverField key={key} driver={key} label={driverLabels[key]} value={state.drivers[key]} onChange={v => changeDriver(key, v)}/>)}</div></Panel>)}
    <Panel title="Earnings classification" subtitle="Choose the pay elements used for each contribution base. Review against your own plan and payroll policy.">
      <div className="table-scroll"><table><caption className="sr-only">Pay element eligibility for employer contributions</caption><thead><tr><th>Pay element</th><th>CPP / CPP2</th><th>EI</th><th>Pension</th><th>WCB</th></tr></thead><tbody>
        {payKeys.map(key => <tr key={key}><th scope="row">{{ base: 'Base salary', overtime: 'Overtime', bonus: 'Bonus', allowance: 'Allowance' }[key]}</th>{(['cpp', 'ei', 'pension', 'wcb'] as const).map(kind => <td key={kind}><input type="checkbox" aria-label={`${key} eligible for ${kind}`} checked={state.classifications[key][kind]} onChange={e => update({ ...state, classifications: { ...state.classifications, [key]: { ...state.classifications[key], [kind]: e.target.checked } } })}/></td>)}</tr>)}
      </tbody></table></div>
    </Panel>
    <Panel title="CPP, CPP2 & EI parameters" subtitle="Published 2026 and 2027 CRA tables verified December 7, 2026. Later years carry forward until you supply assumptions.">
      <div className="table-toolbar"><label htmlFor="parameter-year">Calendar year</label><select id="parameter-year" value={parameterYear} onChange={e => { setParameterYear(Number(e.target.value)); setParameterDraft(null); }}>{Array.from({ length: 10 }, (_, i) => 2026 + i).map(y => <option key={y}>{y}</option>)}</select><span className={`status-tag ${p.status === 'assumed' ? 'amber' : ''}`}>{p.status === 'published' ? 'Published · CRA' : 'Forecast assumption'}</span><Action onClick={() => setParameterDraft({ ...p, status: 'assumed' })}>Edit year assumptions</Action></div>
      <div className="parameter-grid">{parameterFields.map(f => <div key={f.key}><span>{f.label}</span><strong>{f.rate ? `${number(Number(p[f.key]) * 100, 4)}%` : number(Number(p[f.key]), 2)}</strong></div>)}</div>
      <details><summary>Parameter provenance</summary><p className="source-text">{p.source}</p></details>
      {parameterDraft && <div className="inset"><h3>{parameterYear} parameter assumptions</h3><div className="form-grid">{parameterFields.map(f => <Field key={f.key} label={f.label} type="number" min={0} max={f.rate ? 100 : f.key === 'eiMultiplier' ? 3 : 1e9} suffix={f.rate ? '%' : undefined}
        value={Number(parameterDraft[f.key]) * (f.rate ? 100 : 1)} onChange={v => setParameterDraft({ ...parameterDraft, [f.key]: Number(v) / (f.rate ? 100 : 1) })}/>)}
        <Field label="Source / assumption note" value={parameterDraft.source} onChange={v => setParameterDraft({ ...parameterDraft, source: v })}/>
      </div><Note>User-edited parameter sets are labelled assumptions, even when entered from an external source.</Note><div className="actions"><Action onClick={() => setParameterDraft(null)}>Cancel</Action><Action primary onClick={() => { update({ ...state, parameters: [...state.parameters.filter(p => p.year !== parameterYear), parameterDraft].sort((a, b) => a.year - b.year) }); setParameterDraft(null); }}>Apply year</Action></div></div>}
    </Panel>
  </>;
}
