import { useEffect, useMemo, useState } from 'react';
import { GoabBadge, GoabCallout } from '@abgov/react-components';
import {
  LayoutDashboard, Users, SlidersHorizontal, GitCompareArrows, ChartNoAxesCombined,
  Database, ArrowUpRight, ChevronDown, Download, HelpCircle, Save, ShieldCheck,
  PanelLeftClose, PanelLeftOpen, ArrowRight,
} from 'lucide-react';
import { createDemo } from './demo';
import { stateSchema, errorText, type ModelState } from './model';
import { forecast, type Forecast } from './engine';
import { readSaved, saveLocal, download, serialize } from './io';
import { Action, Panel, Note, Kpis, PeriodTable, CostList, compact, cad, number, monthLabel } from './ui';
import { TrendChart, MixChart, WorkforceChart } from './charts';
import { Workforce, Market } from './Workforce';
import { Assumptions } from './Assumptions';
import { Scenarios } from './Scenarios';
import { Data } from './Data';

const pages = [
  { id: 'overview', name: 'Overview', icon: LayoutDashboard, eyebrow: 'Workforce intelligence', title: 'Total compensation', subtitle: 'A clearer view of your people investment.' },
  { id: 'workforce', name: 'Workforce', icon: Users, eyebrow: 'Plan your organization', title: 'Workforce planning', subtitle: 'Shape the workforce behind your forecast.' },
  { id: 'assumptions', name: 'Assumptions', icon: SlidersHorizontal, eyebrow: 'Build your forecast', title: 'Forecast assumptions', subtitle: 'Make every input visible. Make every decision informed.' },
  { id: 'scenarios', name: 'Scenarios', icon: GitCompareArrows, eyebrow: 'Explore the possibilities', title: 'Scenario analysis', subtitle: 'Understand the cost of a different path.' },
  { id: 'market', name: 'Market benchmarks', icon: ChartNoAxesCombined, eyebrow: 'Alberta market context', title: 'Market benchmarks', subtitle: 'Put your compensation assumptions in context.' },
  { id: 'data', name: 'Data & methodology', icon: Database, eyebrow: 'Transparent by design', title: 'Data & methodology', subtitle: 'Your model. Your data. Clear, traceable calculations.' },
] as const;
type PageId = typeof pages[number]['id'];

export default function App() {
  const [state, setState] = useState<ModelState>(createDemo);
  const [selected, setSelected] = useState('baseline');
  const [page, setPage] = useState<PageId>('overview');
  const [error, setError] = useState('');
  const [savedJson, setSavedJson] = useState('');
  const [saveMessage, setSaveMessage] = useState('Not saved yet');
  const [ready, setReady] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [tableMode, setTableMode] = useState('annual');
  useEffect(() => {
    try {
      const saved = readSaved(localStorage);
      if (saved) { setState(saved); setSavedJson(serialize(saved)); setSaveMessage('Loaded browser save'); }
    } catch (e) { setError(`Could not load browser save. Your stored data was not overwritten. ${errorText(e)}`); }
    setReady(true);
  }, []);
  function update(candidate: ModelState) {
    const parsed = stateSchema.safeParse(candidate);
    if (!parsed.success) { setError(`Changes were not applied:\n${errorText(parsed.error)}`); return; }
    setState(parsed.data); setError('');
    if (!parsed.data.scenarios.some(s => s.id === selected)) setSelected('baseline');
  }
  const calculations = useMemo(() => {
    try {
      const results = new Map<string, Forecast>(state.scenarios.map(s => [s.id, forecast(state, s)]));
      return { results, error: '' };
    } catch (e) { return { results: new Map<string, Forecast>(), error: errorText(e) }; }
  }, [state]);
  const scenario = state.scenarios.find(s => s.id === selected) ?? state.scenarios[0];
  const result = calculations.results.get(scenario.id);
  const baseline = calculations.results.get('baseline');
  const currentPage = pages.find(p => p.id === page)!;
  const dirty = savedJson !== serialize(state);
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);
  function save() {
    try {
      saveLocal(localStorage, state); setSavedJson(serialize(state));
      setSaveMessage(`Saved locally at ${new Date().toLocaleTimeString('en-CA', { hour: '2-digit', minute: '2-digit' })}`);
      setError('');
    } catch (e) { setError(`Save failed. Download a JSON backup to preserve your work. ${errorText(e)}`); }
  }
  const start = new Date(`${state.start}-01T00:00:00Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 59, 1));
  function navigate(id: PageId) { setPage(id); window.scrollTo({ top: 0 }); }
  return <div className={collapsed ? 'app collapsed' : 'app'}>
    <a className="skip-link" href="#main">Skip to main content</a>
    <aside className="sidebar">
      <div className="brand"><div className="brand-symbol" aria-hidden="true"><i/><i/><i/></div><div><strong>Alberta</strong><span>Compensation planner</span></div></div>
      <div className="workspace-label">PLANNING WORKSPACE</div>
      <nav aria-label="Main navigation">{pages.map(p => <button key={p.id} aria-label={p.name} title={p.name} onClick={() => navigate(p.id)} className={page === p.id ? 'nav-item active' : 'nav-item'} aria-current={page === p.id ? 'page' : undefined}><p.icon size={19} strokeWidth={1.7}/><span>{p.name}</span>{p.id === 'scenarios' && <em>{state.scenarios.length}</em>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="local-card"><ShieldCheck size={19}/><div><strong>Local & private</strong><span>Data stays on this device</span></div></div>
        <button className="nav-item help-link" onClick={() => navigate('data')}><HelpCircle size={18}/><span>Model guide & sources</span><ArrowUpRight size={14}/></button>
        <div className="sidebar-footer">ALBERTA WORKFORCE PLANNING<br/><span>Independent planning tool · v1.0</span></div>
      </div>
    </aside>
    <div className="app-content">
      <header className="topbar"><div className="breadcrumb"><button className="icon-button menu-toggle" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}</button><span>Compensation planner</span><span className="crumb-separator">/</span><strong>{currentPage.name}</strong></div><div className="topbar-right"><span className="local-indicator"><i/>Local workspace</span><span className="avatar" aria-label="Local user">LP</span></div></header>
      <main id="main" tabIndex={-1}>
        <div className="demo-banner"><span><span className="demo-pill">DEMO DATA</span>Explore with a synthetic Alberta workforce. All inputs are editable.</span><button onClick={() => navigate('data')}>About this model <ArrowRight size={14}/></button></div>
        <div className="page-heading"><div><div className="eyebrow">{currentPage.eyebrow}</div><h1>{currentPage.title}</h1><p>{currentPage.subtitle}</p></div><div className="heading-actions"><Action onClick={() => download('alberta-compensation-backup.json', serialize(state), 'application/json')}><Download size={15}/> Export model</Action><Action primary onClick={save}><Save size={15}/> Save model</Action></div></div>
        <div className="context-bar">
          <div className="scenario-select"><span className="context-label">ACTIVE SCENARIO</span><select aria-label="Active scenario" value={scenario.id} onChange={e => setSelected(e.target.value)}>{state.scenarios.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><ChevronDown size={14} aria-hidden="true"/></div>
          <span className="context-divider"/><div><span className="context-label">FORECAST HORIZON</span><span className="context-value">{monthLabel(state.start)} – {end.toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' })}<span className="horizon-tag">5 years</span></span></div>
          <div className="save-status" role="status"><i className={dirty ? 'unsaved' : ''}/>{dirty ? 'Unsaved changes' : saveMessage}</div>
        </div>
        {error && <div className="error-region" role="alert"><GoabCallout type="emergency" heading="Action needed" maxWidth="100%"><p className="preserve-lines">{error}</p></GoabCallout><button className="text-button" onClick={() => setError('')}>Dismiss message</button></div>}
        {calculations.error && <GoabCallout type="emergency" heading="Forecast could not be calculated" maxWidth="100%">{calculations.error}</GoabCallout>}
        {ready && result && baseline && <>
          {page === 'overview' && <>
            <Kpis result={result} baseline={baseline} state={state}/>
            <div className="overview-grid"><Panel title="Compensation forecast" subtitle="Monthly employer cost · Canadian dollars" action={<span className="status-tag">60 months</span>}>
              <TrendChart result={result} baseline={baseline} name={scenario.name}/><div className="chart-footnote">Includes salary, variable pay, statutory contributions, pension, benefits and WCB.</div>
            </Panel><Panel title="Cost composition" subtitle="Your total investment, broken down"><MixChart result={result}/><CostList costs={result.costs} total={result.total}/></Panel></div>
            <div className="overview-bottom"><Panel title="Workforce trajectory" subtitle="Expected monthly people and full-time equivalents"><WorkforceChart result={result}/>
              <details><summary>View workforce data table</summary><div className="table-scroll small-table"><table><caption className="sr-only">Monthly workforce trajectory</caption><thead><tr><th>Month</th><th>People</th><th>FTE</th><th>Funded positions</th><th>Vacancies</th></tr></thead><tbody>{result.monthly.map(r => <tr key={r.period}><th>{r.period}</th><td>{number(r.headcount)}</td><td>{number(r.fte)}</td><td>{number(r.positions)}</td><td>{number(r.positions - r.headcount)}</td></tr>)}</tbody></table></div></details>
            </Panel><Panel title="Planning notes" subtitle="A transparent forecast starts with clear assumptions.">
              <div className="insight"><div className="insight-icon"><GitCompareArrows size={20}/></div><div><h3>{state.scenarios.length} ways forward</h3><p>Compare the baseline with alternative workforce and compensation decisions.</p><button className="text-button" onClick={() => navigate('scenarios')}>Explore scenarios <ArrowRight size={14}/></button></div></div>
              <div className="insight"><div className="insight-icon green"><ShieldCheck size={20}/></div><div><h3>Source-aware inputs</h3><p>2026–2027 statutory tables are published CRA inputs. Later years are clearly labelled forecasts.</p><button className="text-button" onClick={() => navigate('assumptions')}>Review assumptions <ArrowRight size={14}/></button></div></div>
            </Panel></div>
            <Panel title="Forecast detail" subtitle="Costs reconcile to the total employer investment. Partial fiscal years are not annualized." action={<div className="segmented" role="group" aria-label="Detail reporting frequency"><button aria-pressed={tableMode === 'annual'} onClick={() => setTableMode('annual')}>Annual</button><button aria-pressed={tableMode === 'monthly'} onClick={() => setTableMode('monthly')}>Monthly</button></div>}><PeriodTable rows={tableMode === 'annual' ? result.annual : result.monthly} detail/></Panel>
          </>}
          {page === 'workforce' && <Workforce state={state} update={update} fail={setError}/>}
          {page === 'assumptions' && <Assumptions state={state} update={update}/>}
          {page === 'scenarios' && <Scenarios state={state} update={update} selected={scenario.id} select={setSelected} results={calculations.results} fail={setError}/>}
          {page === 'market' && <Market state={state} update={update} fail={setError}/>}
          {page === 'data' && <Data state={state} update={update} selected={scenario.id} results={calculations.results} fail={setError}/>}
          <details className="warnings"><summary><GoabBadge type="important" content={`${result.warnings.length} forecast notices`}/><span>Review assumptions & limitations</span></summary>{result.warnings.map(w => <p key={w}>{w}</p>)}<p>Pension, benefits, WCB and market benchmarks are illustrative employer assumptions. This is a costing model, not payroll or financial advice.</p></details>
        </>}
        <footer className="main-footer"><span>Alberta Compensation Planner <span className="footer-dot">·</span> Independent local planning tool</span><span>CAD <span className="footer-dot">·</span> {state.fiscal ? 'April–March fiscal reporting' : 'Calendar-year reporting'}</span></footer>
      </main>
    </div>
  </div>;
}
