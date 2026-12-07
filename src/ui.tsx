import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { GoabButton } from '@abgov/react-components';
import { ArrowDownRight, ArrowUpRight, Info } from 'lucide-react';
import { type Costs, costKeys, costLabels, type ModelState, type Drivers, rateKeys } from './model';
import { type Forecast, type Period, difference } from './engine';

export const cad = (n: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(n);
export const compact = (n: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', notation: 'compact', maximumFractionDigits: 2 }).format(n);
export const number = (n: number, digits = 1) => new Intl.NumberFormat('en-CA', { maximumFractionDigits: digits }).format(n);
export const percent = (n: number | null) => n === null ? 'N/A' : `${n > 0 ? '+' : ''}${number(n * 100, 1)}%`;
export const monthLabel = (s: string) => new Date(`${s}-01T00:00:00Z`).toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' });
export const colors = ['#0070b3', '#5b4987', '#009c8a', '#d99c27', '#c25962', '#4b6375', '#388443', '#ad693a', '#8e6faf', '#658130'];

export function Action({ children, onClick, primary = false, destructive = false }: { children: ReactNode; onClick: () => void; primary?: boolean; destructive?: boolean }) {
  return <GoabButton type={primary ? 'primary' : 'secondary'} size="compact" variant={destructive ? 'destructive' : 'normal'} onClick={onClick}>{children}</GoabButton>;
}
export function Drawer({ children, labelId, onClose }: { children: ReactNode; labelId: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return <dialog ref={ref} className="drawer-backdrop" aria-labelledby={labelId}
    onCancel={e => { e.preventDefault(); onClose(); }}>{children}</dialog>;
}
export function Field({ label, value, onChange, type = 'text', suffix, min, max, step = 'any', hint }: {
  label: string; value: string | number | null; onChange: (value: string) => void;
  type?: string; suffix?: string; min?: number; max?: number; step?: number | string; hint?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const [invalid, setInvalid] = useState('');
  useEffect(() => { setDraft(value === null ? '' : String(value)); setInvalid(''); }, [value]);
  function commit(element: HTMLInputElement) {
    if (!element.checkValidity() || (type === 'number' && draft.trim() === '')) {
      setInvalid(element.validationMessage || 'Enter a number.'); return;
    }
    setInvalid('');
    if (draft !== String(value ?? '')) onChange(draft);
  }
  return <div className={`field ${invalid ? 'invalid' : ''}`}>
    <label htmlFor={id}>{label}</label>
    <div className="input-wrap"><input id={id} type={type} value={draft} min={min} max={max} step={step}
      aria-invalid={Boolean(invalid)} aria-describedby={hint || invalid ? `${id}-hint` : undefined}
      onChange={e => { setDraft(e.target.value); setInvalid('Unsaved edit - leave the field to apply.'); }}
      onBlur={e => commit(e.currentTarget)}
      onKeyDown={e => { if (e.key === 'Enter') { e.currentTarget.blur(); } }} />
      {suffix && <span>{suffix}</span>}
    </div>
    {(hint || invalid) && <small id={`${id}-hint`} className={invalid ? 'field-error' : ''}>{invalid || hint}</small>}
  </div>;
}
export function DriverField({ driver, value, onChange, label }: { driver: keyof Drivers; value: number; onChange: (v: number) => void; label: string }) {
  const isRate = rateKeys.includes(driver);
  return <Field label={label} value={isRate ? Number((value * 100).toFixed(6)) : value}
    type="number" min={0} max={isRate ? 100 : driver === 'replacementDelay' ? 60 : driver === 'hiringMultiplier' ? 5 : 1e9}
    step={driver === 'replacementDelay' ? 1 : 'any'}
    suffix={isRate ? '%' : driver === 'replacementDelay' ? 'months' : driver === 'hiringMultiplier' ? 'x' : 'CAD'}
    onChange={v => onChange(Number(v) / (isRate ? 100 : 1))}
    hint={driver.endsWith('Ceiling') ? '0 = no ceiling (employer assumption)' : undefined} />;
}
export function Panel({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}
export function Note({ children }: { children: ReactNode }) {
  return <div className="note"><Info size={17} aria-hidden="true" /><div>{children}</div></div>;
}
export function Delta({ value, label = 'vs. baseline' }: { value: number | null; label?: string }) {
  const Icon = (value ?? 0) > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className={`delta ${(value ?? 0) > 0 ? 'up' : 'down'}`}><Icon size={15} aria-hidden="true" />{percent(value)} <span>{label}</span></span>;
}
export function Kpis({ result, baseline, state }: { result: Forecast; baseline: Forecast; state: ModelState }) {
  const budget = result.monthly.reduce((n, r) => n + r.budget, 0);
  return <div className="kpis">
    <div className="kpi"><div className="eyebrow">Total employer cost</div><strong>{compact(result.total)}</strong><Delta value={difference(result.total, baseline.total)} /><small>60-month forecast · CAD</small></div>
    <div className="kpi"><div className="eyebrow">Annualized cost / FTE</div><strong>{result.averageFte ? compact(result.total / 5 / result.averageFte) : 'N/A'}</strong><span className="muted">Fully loaded employer cost</span><small>Based on average monthly FTE</small></div>
    <div className="kpi"><div className="eyebrow">Average workforce</div><strong>{number(result.averageFte)} <em>FTE</em></strong><span className="muted">{number(result.monthly[59].headcount)} people at forecast end</span><small>Expected workforce, including attrition</small></div>
    <div className="kpi"><div className="eyebrow">Budget variance</div><strong className={result.total > budget ? 'warning-text' : ''}>{compact(result.total - budget)}</strong><span className="muted">{result.total > budget ? 'Above' : 'Below'} the {compact(budget)} envelope</span><small>Opening annual budget {compact(state.annualBudget)}</small></div>
  </div>;
}
export function PeriodTable({ rows, detail = false }: { rows: Period[]; detail?: boolean }) {
  return <div className="table-scroll"><table><caption className="sr-only">Forecast cost and workforce by reporting period, Canadian dollars</caption><thead><tr>
    <th scope="col">Period</th><th scope="col">Avg. FTE</th><th scope="col">Base salary</th><th scope="col">Employer cost</th><th scope="col">Budget</th><th scope="col">Variance</th>
    {detail && costKeys.filter(k => k !== 'base').map(k => <th key={k} scope="col">{costLabels[k]}</th>)}
  </tr></thead><tbody>{rows.map(r => <tr key={r.period}><th scope="row">{r.period}{r.months !== 12 && r.months > 1 ? ` (${r.months} mo)` : ''}</th>
    <td>{number(r.fte)}</td><td>{cad(r.base)}</td><td className="strong">{cad(r.total)}</td><td>{cad(r.budget)}</td><td className={r.total > r.budget ? 'warning-text' : ''}>{cad(r.total - r.budget)}</td>
    {detail && costKeys.filter(k => k !== 'base').map(k => <td key={k}>{cad(r[k])}</td>)}
  </tr>)}</tbody></table></div>;
}
export function CostList({ costs, total }: { costs: Costs; total: number }) {
  return <div className="cost-list">{costKeys.filter(k => costs[k] !== 0).sort((a, b) => costs[b] - costs[a]).map(k => <div key={k}>
    <span>{costLabels[k]}</span><strong>{compact(costs[k])}</strong><small>{total ? number(costs[k] / total * 100) : '0'}%</small>
  </div>)}</div>;
}
