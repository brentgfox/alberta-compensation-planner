import { useMemo, useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import { type ModelState, type Drivers, type Scenario, driverLabels, rateKeys } from './model';
import { forecast, difference, sensitivity, type Forecast } from './engine';
import { Action, DriverField, Field, Panel, Note, cad, compact, number, percent, Delta, colors } from './ui';
import { ComparisonChart } from './charts';

type Props = {
  state: ModelState; selected: string; select: (id: string) => void; update: (next: ModelState) => void;
  results: Map<string, Forecast>; fail: (message: string) => void;
};
export function Scenarios({ state, selected, select, update, results, fail }: Props) {
  const [editing, setEditing] = useState<Scenario | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [driver, setDriver] = useState<keyof Drivers>('cola');
  const [low, setLow] = useState(1);
  const [high, setHigh] = useState(5);
  const [sensitivityResult, setSensitivityResult] = useState<{ value: number; total: number }[] | null>(null);
  const [sensitivityError, setSensitivityError] = useState('');
  const [sensitivityName, setSensitivityName] = useState('');
  const [ranked, setRanked] = useState<{ label: string; impact: number; range: string }[]>([]);
  const [comparison, setComparison] = useState(state.scenarios.slice(0, 3).map(s => s.id));
  const scenario = state.scenarios.find(s => s.id === selected)!;
  const baseline = results.get('baseline')!;
  const chosen = state.scenarios.filter(s => comparison.includes(s.id)).map(s => ({ name: s.name, result: results.get(s.id)! }));
  const effective = { ...state.drivers, ...scenario.overrides };
  const rates = rateKeys.includes(driver);
  const snapshot = useMemo(() => JSON.stringify(state), [state]);
  // Sensitivity results belong to a specific immutable model snapshot.
  const [resultSnapshot, setResultSnapshot] = useState('');
  const stale = resultSnapshot !== snapshot;
  function clone(source: Scenario) {
    if (state.scenarios.length >= 20) { fail('The local model supports up to 20 scenarios. Remove an alternative before adding one.'); return; }
    const id = crypto.randomUUID();
    let copyName = `${source.name.slice(0, 80)} copy`;
    let suffix = 2;
    while (state.scenarios.some(s => s.name === copyName)) copyName = `${source.name.slice(0, 80)} copy ${suffix++}`;
    const copy = { ...structuredClone(source), id, name: copyName };
    update({ ...state, scenarios: [...state.scenarios, copy] }); select(id); setEditing(copy);
  }
  function runSensitivity() {
    try {
      if (low > high) throw new Error('Low input cannot exceed high input.');
      const base = effective[driver] * (rates ? 100 : 1);
      if (low > base || high < base) throw new Error(`The range must contain the selected scenario input (${number(base, 4)}).`);
      setSensitivityResult(sensitivity(state, scenario, driver, low / (rates ? 100 : 1), high / (rates ? 100 : 1)));
      const baseTotal = results.get(selected)!.total;
      const ranking: { label: string; impact: number; range: string }[] = [];
      for (const key of ['cola', 'merit', 'attrition', 'benefitInflation', 'pensionRate'] as const) {
        const baseValue = effective[key];
        const lo = Math.max(0, baseValue - .01), hi = Math.min(1, baseValue + .01);
        const runs = sensitivity(state, scenario, key, lo, hi);
        ranking.push({ label: driverLabels[key], impact: Math.max(...runs.map(r => Math.abs(r.total - baseTotal))), range: `${number(lo * 100)}% to ${number(hi * 100)}%` });
      }
      setRanked(ranking.sort((a, b) => b.impact - a.impact));
      setSensitivityName(`${scenario.name} · ${driverLabels[driver]}`);
      setResultSnapshot(snapshot); setSensitivityError('');
    } catch (e) { setSensitivityError(e instanceof Error ? e.message : String(e)); }
  }
  return <>
    <div className="section-lead"><p className="muted">Test decisions before they become commitments.</p><Action primary onClick={() => clone(scenario)}><Plus size={15}/> New scenario</Action></div>
    <div className="scenario-cards">{state.scenarios.map((s, i) => <section className={`scenario-card ${selected === s.id ? 'selected' : ''}`} key={s.id}>
      <div className="scenario-card-top"><span className="scenario-dot" style={{ background: colors[i % colors.length] }}/><span className="eyebrow">{s.id === 'baseline' ? 'Reference scenario' : `Alternative ${i}`}</span><input type="checkbox" aria-label={`Compare ${s.name}`} checked={comparison.includes(s.id)} onChange={e => setComparison(e.target.checked ? [...comparison, s.id] : comparison.filter(id => id !== s.id))}/></div>
      <h2>{s.name}</h2><p>{s.description}</p><strong className="scenario-total">{compact(results.get(s.id)!.total)}</strong><Delta value={difference(results.get(s.id)!.total, baseline.total)}/>
      <div className="scenario-card-actions"><button className="text-button" onClick={() => { select(s.id); setSensitivityResult(null); }}>View forecast</button>{s.id !== 'baseline' && <button className="text-button" onClick={() => { setEditing(structuredClone(s)); setConfirmDelete(false); }}>Edit</button>}<button aria-label={`Clone ${s.name}`} className="icon-button" onClick={() => clone(s)}><Copy size={16}/></button></div>
    </section>)}</div>
    {editing && <Panel title={`Edit scenario: ${editing.name}`} subtitle="Only checked drivers override baseline assumptions. Overrides start at the selected month; annual raises still apply in January.">
      <div className="form-grid"><Field label="Scenario name" value={editing.name} onChange={v => setEditing({ ...editing, name: v })}/><Field label="Description" value={editing.description} onChange={v => setEditing({ ...editing, description: v })}/>
        <Field label="Effective month offset (0 = opening)" type="number" min={0} max={59} step={1} value={editing.effectiveMonth} onChange={v => setEditing({ ...editing, effectiveMonth: Number(v) })}/></div>
      <div className="override-grid">{(Object.keys(driverLabels) as (keyof Drivers)[]).map(key => {
        const enabled = editing.overrides[key] !== undefined;
        return <div key={key} className={enabled ? 'override enabled' : 'override'}><label className="check-label"><input type="checkbox" checked={enabled} onChange={e => { const overrides = { ...editing.overrides }; if (e.target.checked) overrides[key] = state.drivers[key]; else delete overrides[key]; setEditing({ ...editing, overrides }); }}/>Override {driverLabels[key].toLowerCase()}</label>
          {enabled ? <DriverField driver={key} label={driverLabels[key]} value={editing.overrides[key]!} onChange={v => setEditing({ ...editing, overrides: { ...editing.overrides, [key]: v } })}/> : <small>Uses baseline: {number(state.drivers[key] * (rateKeys.includes(key) ? 100 : 1))}{rateKeys.includes(key) ? '%' : ''}</small>}</div>;
      })}</div>
      {confirmDelete && <div className="inline-warning">Delete this scenario? Saved backups are not changed.<div className="actions"><Action destructive onClick={() => { update({ ...state, scenarios: state.scenarios.filter(s => s.id !== editing.id) }); if (selected === editing.id) select('baseline'); setEditing(null); }}>Confirm deletion</Action></div></div>}
      <div className="actions"><Action onClick={() => setEditing(null)}>Cancel</Action><Action onClick={() => setConfirmDelete(true)}>Delete scenario</Action><Action primary onClick={() => { update({ ...state, scenarios: state.scenarios.map(s => s.id === editing.id ? editing : s) }); setEditing(null); }}>Apply scenario</Action></div>
    </Panel>}
    <Panel title="Compare scenarios" subtitle="Select scenarios using the checkboxes above. Partial fiscal periods contain only included forecast months.">
      {chosen.length ? <><ComparisonChart forecasts={chosen}/><div className="table-scroll"><table><caption className="sr-only">Annual scenario comparison, Canadian dollars</caption><thead><tr><th>Period</th>{chosen.map(f => <th key={f.name}>{f.name}</th>)}</tr></thead><tbody>
        {chosen[0].result.annual.map((p, i) => <tr key={p.period}><th scope="row">{p.period} ({p.months} mo)</th>{chosen.map(f => <td key={f.name}>{cad(f.result.annual[i]?.total ?? 0)}</td>)}</tr>)}
        <tr className="total-row"><th scope="row">60-month total</th>{chosen.map(f => <td key={f.name}>{cad(f.result.total)}</td>)}</tr>
        <tr><th scope="row">vs. baseline</th>{chosen.map(f => <td key={f.name}>{percent(difference(f.result.total, baseline.total))}</td>)}</tr>
        <tr><th scope="row">Average FTE</th>{chosen.map(f => <td key={f.name}>{number(f.result.averageFte)}</td>)}</tr>
      </tbody></table></div></> : <p className="empty">Select at least one scenario to compare.</p>}
    </Panel>
    <Panel title="Assumption differences" subtitle="Only explicit overrides are shown; blank values inherit baseline.">
      <div className="table-scroll"><table><caption className="sr-only">Scenario inputs and effective offsets</caption><thead><tr><th>Driver</th>{state.scenarios.map(s => <th key={s.id}>{s.name}</th>)}</tr></thead><tbody>
        <tr><th scope="row">Effective month offset</th>{state.scenarios.map(s => <td key={s.id}>{s.effectiveMonth}</td>)}</tr>
        {(Object.keys(driverLabels) as (keyof Drivers)[]).filter(key => state.scenarios.some(s => s.overrides[key] !== undefined)).map(key => <tr key={key}><th scope="row">{driverLabels[key]}</th>{state.scenarios.map(s => <td key={s.id}>{s.id === 'baseline' || s.overrides[key] !== undefined ? `${number((s.overrides[key] ?? state.drivers[key]) * (rateKeys.includes(key) ? 100 : 1), 3)}${rateKeys.includes(key) ? '%' : ''}` : 'Inherits baseline'}</td>)}</tr>)}
      </tbody></table></div>
    </Panel>
    <Panel title="Sensitivity lab" subtitle={`One driver at a time · selected scenario: ${scenario.name}`}>
      <div className="sensitivity-controls"><div className="field"><label htmlFor="sensitivity-driver">Driver</label><select id="sensitivity-driver" value={driver} onChange={e => {
        const key = e.target.value as keyof Drivers; setDriver(key); const value = effective[key] * (rateKeys.includes(key) ? 100 : 1);
        setLow(Math.max(0, value - (rateKeys.includes(key) ? 1 : key === 'replacementDelay' ? 1 : value * .2)));
        setHigh(value + (rateKeys.includes(key) ? 1 : key === 'replacementDelay' ? 1 : Math.max(1, value * .2)));
        setSensitivityResult(null);
      }}>{(Object.keys(driverLabels) as (keyof Drivers)[]).map(key => <option value={key} key={key}>{driverLabels[key]}</option>)}</select></div>
        <Field label={`Low input${rates ? ' (%)' : ''}`} type="number" min={0} value={low} onChange={v => { setLow(Number(v)); setSensitivityResult(null); }}/>
        <Field label={`High input${rates ? ' (%)' : ''}`} type="number" min={0} value={high} onChange={v => { setHigh(Number(v)); setSensitivityResult(null); }}/>
        <Action primary onClick={runSensitivity}>Run sensitivity</Action>
      </div>
      {sensitivityError && <p className="field-error" role="alert">{sensitivityError}</p>}
      {sensitivityResult && !stale && <><h3>{sensitivityName}</h3><div className="sensitivity-results">{sensitivityResult.map((r, i) => <div key={i}><span>{['Low', 'Scenario base', 'High'][i]} · {number(r.value * (rates ? 100 : 1), 4)}{rates ? '%' : ''}</span><strong>{compact(r.total)}</strong><small>{cad(r.total - results.get(selected)!.total)} vs. selected scenario</small></div>)}</div>
        <h3>Which assumptions matter most?</h3><p className="muted">Maximum absolute impact for ±1 percentage point; other inputs held constant.</p>
        <div className="tornado">{ranked.map(r => <div key={r.label}><span>{r.label}<small>{r.range}</small></span><div><i style={{ width: `${ranked[0].impact ? r.impact / ranked[0].impact * 100 : 0}%` }}/></div><strong>{compact(r.impact)}</strong></div>)}</div>
      </>}
      {sensitivityResult && stale && <Note>The model changed. Run sensitivity again to refresh these results.</Note>}
      <Note>Deterministic sensitivity, not a probability distribution or confidence interval. Effective dates are retained; replacement-delay changes affect only vacancies created after that change.</Note>
    </Panel>
  </>;
}
