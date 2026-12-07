import { useState } from 'react';
import { GoabBadge } from '@abgov/react-components';
import { Plus, Search } from 'lucide-react';
import { type ModelState, type Cohort, cohortSchema } from './model';
import { Action, Drawer, Field, Panel, Note, cad, number, percent } from './ui';
import { createDemo } from './demo';

type Props = { state: ModelState; update: (next: ModelState) => void; fail: (message: string) => void };
const numericFields: { key: keyof Cohort; label: string; max?: number }[] = [
  { key: 'headcount', label: 'Opening people', max: 100000 },
  { key: 'positions', label: 'Funded positions', max: 100000 },
  { key: 'fraction', label: 'FTE per person', max: 1 },
  { key: 'salary', label: 'Annual full-time salary (CAD)' },
  { key: 'hours', label: 'Annual full-time paid hours', max: 3000 },
  { key: 'overtimeHours', label: 'Annual overtime hours / person', max: 2000 },
  { key: 'overtimeMultiplier', label: 'Overtime multiplier', max: 3 },
  { key: 'allowance', label: 'Annual allowance / person (CAD)' },
  { key: 'annualNewPositions', label: 'New positions / year', max: 100000 },
  { key: 'hireStartMonth', label: 'Expansion begins (month offset)', max: 60 },
];
const ytdFields = [
  ['ytdPensionable', 'CPP pensionable earnings'], ['ytdInsurable', 'EI insurable earnings'],
  ['ytdCpp', 'Employer CPP paid'], ['ytdCpp2', 'Employer CPP2 paid'], ['ytdEi', 'Employer EI paid'],
  ['ytdPension', 'Plan-eligible earnings'], ['ytdWcb', 'WCB-eligible earnings'],
] as const;

export function Workforce({ state, update, fail }: Props) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('All departments');
  const [editing, setEditing] = useState<Cohort | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const shown = state.cohorts.filter(c => `${c.role} ${c.department} ${c.location}`.toLowerCase().includes(query.toLowerCase()) && (department === 'All departments' || c.department === department));
  function apply() {
    const parsed = cohortSchema.safeParse(editing);
    if (!parsed.success) { fail(parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('\n')); return; }
    const exists = state.cohorts.some(c => c.id === parsed.data.id);
    update({ ...state, cohorts: exists ? state.cohorts.map(c => c.id === parsed.data.id ? parsed.data : c) : [...state.cohorts, parsed.data] });
    setEditing(null);
  }
  return <>
    <div className="summary-strip">
      <div><strong>{number(state.cohorts.reduce((n, c) => n + c.headcount, 0))}</strong><span>Opening people</span></div>
      <div><strong>{number(state.cohorts.reduce((n, c) => n + c.headcount * c.fraction, 0))}</strong><span>Opening FTE</span></div>
      <div><strong>{number(state.cohorts.reduce((n, c) => n + c.positions - c.headcount, 0))}</strong><span>Funded vacancies</span></div>
      <div><strong>{new Set(state.cohorts.map(c => c.department)).size}</strong><span>Departments</span></div>
    </div>
    <Panel title="Workforce cohorts" subtitle="Plan roles, not personal employee records." action={<Action primary onClick={() => { setEditing({ ...createDemo().cohorts[0], id: crypto.randomUUID(), role: 'New role', headcount: 1, positions: 1 }); setConfirmDelete(false); }}><Plus size={15}/> Add cohort</Action>}>
      <div className="table-toolbar"><div className="search"><Search size={16} aria-hidden="true"/><input aria-label="Search workforce" placeholder="Search role, department or location" value={query} onChange={e => setQuery(e.target.value)}/></div>
        <select aria-label="Filter department" value={department} onChange={e => setDepartment(e.target.value)}><option>All departments</option>{[...new Set(state.cohorts.map(c => c.department))].map(d => <option key={d}>{d}</option>)}</select>
        <span className="muted">{shown.length} cohorts</span>
      </div>
      <div className="table-scroll"><table><caption className="sr-only">Opening workforce and annual salary by role</caption><thead><tr><th>Role / department</th><th>Location</th><th>People</th><th>FTE</th><th>Vacancies</th><th>Full-time salary</th><th>Action</th></tr></thead>
        <tbody>{shown.map(c => <tr key={c.id}><th scope="row">{c.role}<small className="cell-sub">{c.department}</small></th><td>{c.location}</td><td>{number(c.headcount)}</td><td>{number(c.headcount * c.fraction)}</td><td>{number(c.positions - c.headcount)}</td><td>{cad(c.salary)}</td><td><button className="text-button" onClick={() => { setEditing(structuredClone(c)); setConfirmDelete(false); }}>Edit <span className="sr-only">{c.role}</span></button></td></tr>)}</tbody></table>
        {!shown.length && <p className="empty">No cohorts match these filters.</p>}
      </div>
    </Panel>
    <Note>Salary is annual full-time pay; FTE fraction scales base salary and bonuses. Benefits and statutory caps are per person. Expansion hires add positions; replacements only fill existing vacancies.</Note>
    {editing && <Drawer labelId="cohort-title" onClose={() => setEditing(null)}><section className="editor-drawer">
      <header><div className="eyebrow">Workforce planning</div><h2 id="cohort-title">{editing.role}</h2><p>Changes apply to all scenarios using this workforce.</p></header>
      <div className="form-grid">
        {(['role', 'department', 'location'] as const).map(key => <Field key={key} label={key[0].toUpperCase() + key.slice(1)} value={editing[key]} onChange={v => setEditing({ ...editing, [key]: v })}/>)}
        {numericFields.map(({ key, label, max }) => <Field key={key} label={label} type="number" min={key === 'fraction' ? .01 : key === 'hours' || key === 'overtimeMultiplier' ? 1 : 0} max={max ?? 1e9} step={key === 'hireStartMonth' ? 1 : 'any'} value={Number(editing[key])} onChange={v => setEditing({ ...editing, [key]: Number(v) })}/>)}
        <Field label="Annual bonus (% of base)" type="number" min={0} max={100} value={editing.bonusRate * 100} onChange={v => setEditing({ ...editing, bonusRate: Number(v) / 100 })}/>
      </div>
      <fieldset><legend>Contribution eligibility</legend>{(['cppEligible', 'eiEligible', 'pensionEligible'] as const).map((key, i) => <label className="check-label" key={key}><input type="checkbox" checked={editing[key]} onChange={e => setEditing({ ...editing, [key]: e.target.checked })}/>{['CPP / CPP2', 'EI', 'Employer pension'][i]}</label>)}</fieldset>
      <details open={!state.start.endsWith('-01')}><summary>Opening year-to-date balances</summary><p className="muted">Per person in this cohort, before forecast start. Required for midyear starts; ignored for January. Earnings, not contributions, are required for pension and WCB ceilings.</p>
        <div className="form-grid">{ytdFields.map(([key, label]) => <Field key={key} label={label} value={editing[key]} type="number" min={0} max={1e9} onChange={v => setEditing({ ...editing, [key]: Number(v) })}/>)}</div>
      </details>
      {confirmDelete && <div className="inline-warning">Remove this cohort from every scenario? This change can only be undone by restoring a backup.<div className="actions"><Action destructive onClick={() => { if (state.cohorts.length === 1) { fail('Keep at least one workforce cohort.'); return; } update({ ...state, cohorts: state.cohorts.filter(c => c.id !== editing.id) }); setEditing(null); }}>Confirm removal</Action></div></div>}
      <div className="drawer-actions"><Action onClick={() => setEditing(null)}>Cancel</Action><Action onClick={() => setConfirmDelete(true)}>Remove</Action><Action primary onClick={apply}>Apply cohort</Action></div>
    </section></Drawer>}
  </>;
}

export function Market({ state, update }: Props) {
  const [editing, setEditing] = useState<Cohort | null>(null);
  return <>
    <Note>These salary ranges are illustrative, not researched Alberta market evidence. Enter your own licensed or public-source benchmarks. Comparison uses full-time annual base salary only.</Note>
    <Panel title="Alberta market positioning" subtitle="Compare like-for-like roles, geography and effective dates.">
      <div className="table-scroll"><table><caption className="sr-only">Editable illustrative Alberta salary benchmarks</caption><thead><tr><th>Role / geography</th><th>Your base salary</th><th>Market range</th><th>Compa-ratio</th><th>Source / effective date</th><th>Action</th></tr></thead>
        <tbody>{state.cohorts.map(c => {
          const ratio = c.marketMid ? c.salary / c.marketMid : null;
          const stale = new Date(c.marketDate).getTime() < Date.now() - 365 * 86400000;
          return <tr key={c.id}><th scope="row">{c.role}<small className="cell-sub">{c.location}</small></th><td>{cad(c.salary)}</td>
            <td><span className="range-values">{cad(c.marketLow)} - {cad(c.marketHigh)}</span><small className="cell-sub">Midpoint {cad(c.marketMid)}</small></td>
            <td><strong>{ratio === null ? 'N/A' : `${number(ratio * 100)}%`}</strong><small className="cell-sub">{ratio === null ? 'No midpoint' : `${percent(ratio - 1)} to midpoint`}</small></td>
            <td><span className="source-text">{c.marketSource || 'Missing source'}</span><small className="cell-sub">{c.marketDate}{stale ? ' · Older than one year' : ''}</small><GoabBadge type={c.marketSource.startsWith('Illustrative') || !c.marketSource ? 'important' : 'information'} content={c.marketSource.startsWith('Illustrative') ? 'Illustrative' : !c.marketSource ? 'Unsourced' : 'User-supplied'}/></td>
            <td><button className="text-button" onClick={() => setEditing(structuredClone(c))}>Edit<span className="sr-only"> benchmark for {c.role}</span></button></td></tr>;
        })}</tbody></table></div>
    </Panel>
    {editing && <Panel title={`Edit benchmark: ${editing.role}`} subtitle="Ranges must be ordered low <= midpoint <= high.">
      <div className="form-grid">{(['marketLow', 'marketMid', 'marketHigh'] as const).map(key => <Field key={key} label={{ marketLow: 'Range minimum (CAD)', marketMid: 'Market midpoint (CAD)', marketHigh: 'Range maximum (CAD)' }[key]} type="number" min={0} value={editing[key]} onChange={v => setEditing({ ...editing, [key]: Number(v) })}/>)}
        <Field label="Source / methodology reference" value={editing.marketSource} onChange={v => setEditing({ ...editing, marketSource: v })}/>
        <Field label="Effective date" type="date" value={editing.marketDate} onChange={v => setEditing({ ...editing, marketDate: v })}/>
      </div><div className="actions"><Action onClick={() => setEditing(null)}>Cancel</Action><Action primary onClick={() => { const p = cohortSchema.safeParse(editing); if (!p.success) return; update({ ...state, cohorts: state.cohorts.map(c => c.id === editing.id ? editing : c) }); setEditing(null); }}>Apply benchmark</Action></div>
      {!cohortSchema.safeParse(editing).success && <p className="field-error" role="alert">Check the benchmark range order and required fields before applying.</p>}
    </Panel>}
  </>;
}
