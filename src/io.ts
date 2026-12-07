import Papa from 'papaparse';
import { cohortSchema, stateSchema, errorText, type ModelState, type Cohort } from './model';

export const STORAGE_KEY = 'alberta-compensation.v1';
export function serialize(state: ModelState): string {
  return JSON.stringify(stateSchema.parse(state), null, 2);
}
export function deserialize(text: string): ModelState {
  if (text.length > 10_000_000) throw new Error('Backup exceeds the 10 MB limit.');
  return stateSchema.parse(JSON.parse(text));
}
export function readSaved(storage: Pick<Storage, 'getItem'>): ModelState | null {
  const saved = storage.getItem(STORAGE_KEY);
  return saved === null ? null : deserialize(saved);
}
export function saveLocal(storage: Pick<Storage, 'setItem'>, state: ModelState): void {
  storage.setItem(STORAGE_KEY, serialize(state));
}
export function toCsv(rows: Record<string, unknown>[]): string {
  return Papa.unparse(rows, { escapeFormulae: true, newline: '\r\n' });
}
export function importCohorts(text: string, template: Cohort): Cohort[] {
  if (text.length > 2_000_000) throw new Error('Workforce CSV exceeds the 2 MB limit.');
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: 'greedy' });
  if (parsed.errors.length) throw new Error(parsed.errors.map(e => `CSV row ${(e.row ?? 0) + 2}: ${e.message}`).join('\n'));
  const fields = Object.keys(template);
  const missing = fields.filter(f => !parsed.meta.fields?.includes(f));
  const extra = (parsed.meta.fields ?? []).filter(f => !fields.includes(f));
  if (missing.length || extra.length)
    throw new Error(`CSV headers must match the template. Missing: ${missing.join(', ') || 'none'}. Unknown: ${extra.join(', ') || 'none'}.`);
  if (!parsed.data.length || parsed.data.length > 200) throw new Error('Import between 1 and 200 cohort rows.');
  const failures: string[] = [];
  const result: Cohort[] = [];
  for (const [i, row] of parsed.data.entries()) {
    const converted: Record<string, unknown> = {};
    for (const key of fields) {
      const sample = template[key as keyof Cohort];
      const raw = row[key]?.trim() ?? '';
      if (key.startsWith('ytd')) converted[key] = raw === '' ? null : Number(raw);
      else if (typeof sample === 'number') converted[key] = raw === '' ? NaN : Number(raw);
      else if (typeof sample === 'boolean') converted[key] = raw === 'true' ? true : raw === 'false' ? false : raw;
      else converted[key] = raw;
    }
    const validated = cohortSchema.safeParse(converted);
    if (!validated.success) failures.push(`Row ${i + 2}: ${errorText(validated.error)}`);
    else result.push(validated.data);
  }
  if (failures.length) throw new Error(failures.join('\n'));
  if (new Set(result.map(c => c.id)).size !== result.length) throw new Error('Imported cohort IDs must be unique.');
  return result;
}
export function download(name: string, content: string, type = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name;
  document.body.append(anchor); anchor.click(); anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
