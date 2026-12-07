import {
  ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, Legend,
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';
import { type Forecast } from './engine';
import { cad, compact, colors, monthLabel } from './ui';
import { costKeys, costLabels } from './model';

export function TrendChart({ result, baseline, name }: { result: Forecast; baseline: Forecast; name: string }) {
  const data = result.monthly.map((r, i) => ({ period: monthLabel(r.period), Selected: r.total, Baseline: baseline.monthly[i].total, Budget: r.budget }));
  return <div className="chart" role="img" aria-label={`Monthly employer cost for ${name}, baseline and budget. Exact values are in the monthly data table.`}>
    <ResponsiveContainer width="100%" height={290}><AreaChart data={data} margin={{ top: 15, right: 12, bottom: 0, left: 8 }}>
      <defs><linearGradient id="cost-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0070b3" stopOpacity={.17}/><stop offset="100%" stopColor="#0070b3" stopOpacity={.01}/></linearGradient></defs>
      <CartesianGrid vertical={false} stroke="#e9edf0" strokeDasharray="3 3" />
      <XAxis dataKey="period" tickLine={false} axisLine={false} minTickGap={80} tick={{ fontSize: 11, fill: '#596976' }} />
      <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#596976' }} width={65} />
      <Tooltip formatter={(v: number) => cad(v)} contentStyle={{ borderRadius: 8, border: '1px solid #d5dee5', fontSize: 13 }} />
      <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, paddingTop: 16 }} />
      <Area type="monotone" dataKey="Selected" name={name} stroke="#0070b3" fill="url(#cost-fill)" strokeWidth={2.5} />
      <Area type="monotone" dataKey="Baseline" stroke="#6b7280" fill="none" strokeDasharray="5 4" strokeWidth={1.5} />
      <Area type="monotone" dataKey="Budget" stroke="#b37c17" fill="none" strokeDasharray="2 4" strokeWidth={1.5} />
    </AreaChart></ResponsiveContainer>
  </div>;
}
export function MixChart({ result }: { result: Forecast }) {
  const data = costKeys.filter(k => result.costs[k] > 0).map(k => ({ name: costLabels[k], value: result.costs[k] }));
  return <div className="donut-wrap" role="img" aria-label="Compensation cost mix. Exact values are listed below.">
    <ResponsiveContainer width="100%" height={210}><PieChart><Pie data={data} dataKey="value" innerRadius={66} outerRadius={88} paddingAngle={1.5} stroke="none">
      {data.map((d, i) => <Cell key={d.name} fill={colors[i % colors.length]} />)}
    </Pie><Tooltip formatter={(v: number) => cad(v)} /></PieChart></ResponsiveContainer>
    <div className="donut-label"><strong>{result.total ? Math.round(result.costs.base / result.total * 100) : 0}%</strong><span>base salary</span></div>
  </div>;
}
export function ComparisonChart({ forecasts }: { forecasts: { name: string; result: Forecast }[] }) {
  const data = forecasts[0].result.annual.map((p, i) => Object.fromEntries([
    ['period', p.period], ...forecasts.map(f => [f.name, f.result.annual[i]?.total ?? 0]),
  ]));
  return <div className="chart" role="img" aria-label="Annual cost comparison by scenario. Exact values are in the comparison table."><ResponsiveContainer width="100%" height={300}><BarChart data={data} margin={{ top: 20, right: 10, left: 10 }}>
    <CartesianGrid vertical={false} stroke="#e9edf0" /><XAxis dataKey="period" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
    <YAxis tickFormatter={compact} axisLine={false} tickLine={false} tick={{ fontSize: 11 }} /><Tooltip formatter={(v: number) => cad(v)} /><Legend wrapperStyle={{ fontSize: 12 }} />
    {forecasts.map((f, i) => <Bar key={f.name} name={f.name} dataKey={f.name} fill={colors[i % colors.length]} radius={[3, 3, 0, 0]} />)}
  </BarChart></ResponsiveContainer></div>;
}
export function WorkforceChart({ result }: { result: Forecast }) {
  return <div role="img" aria-label="Forecast headcount and FTE, available in the table below." className="chart"><ResponsiveContainer width="100%" height={220}>
    <LineChart data={result.monthly}><CartesianGrid vertical={false} stroke="#e9edf0"/><XAxis dataKey="period" minTickGap={80} tick={{ fontSize: 11 }}/><YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }}/>
      <Tooltip /><Legend /><Line dataKey="headcount" name="People" stroke="#0070b3" dot={false} strokeWidth={2}/><Line dataKey="fte" name="FTE" stroke="#009c8a" strokeDasharray="5 3" dot={false} strokeWidth={2}/>
    </LineChart>
  </ResponsiveContainer></div>;
}
