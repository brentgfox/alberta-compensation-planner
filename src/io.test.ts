import { describe, expect, it } from 'vitest';
import { createDemo } from './demo';
import { deserialize, importCohorts, readSaved, saveLocal, serialize, toCsv } from './io';

describe('Persistence and data interchange', () => {
  it('round-trips the entire model without losing scenarios or provenance', () => {
    const state = createDemo();
    expect(deserialize(serialize(state))).toEqual(state);
    let saved = '';
    saveLocal({ setItem: (_, v) => { saved = v; } }, state);
    expect(readSaved({ getItem: () => saved })).toEqual(state);
    expect(readSaved({ getItem: () => null })).toBeNull();
  });
  it('surfaces corruption, unknown versions and storage errors', () => {
    expect(() => deserialize('{broken')).toThrow();
    expect(() => deserialize(JSON.stringify({ ...createDemo(), version: 42 }))).toThrow();
    expect(() => saveLocal({ setItem: () => { throw new Error('quota exceeded'); } }, createDemo())).toThrow('quota exceeded');
    expect(() => readSaved({ getItem: () => { throw new Error('storage blocked'); } })).toThrow('storage blocked');
  });
  it('round-trips workforce CSV including booleans, null YTD and quoted text', () => {
    const s = createDemo(); s.cohorts[0].role = 'Policy, planning "advisor"';
    const text = toCsv(s.cohorts);
    expect(importCohorts(text, s.cohorts[0])).toEqual(s.cohorts);
  });
  it('rejects bad rows, duplicate IDs and missing headers without partial results', () => {
    const s = createDemo(); const c = s.cohorts[0];
    expect(() => importCohorts(toCsv([{ ...c, salary: 'not a number' }]), c)).toThrow(/Row 2/);
    expect(() => importCohorts(toCsv([c, c]), c)).toThrow(/unique/);
    expect(() => importCohorts('role,salary\nAnalyst,80000', c)).toThrow(/headers/);
    expect(() => importCohorts(toCsv([{ ...c, headcount: '' }]), c)).toThrow(/Row 2/);
    expect(() => importCohorts(toCsv([{ ...c, cppEligible: 'yes' }]), c)).toThrow(/Row 2/);
  });
  it('escapes spreadsheet formula payloads on export', () => {
    for (const payload of ['=1+1', '+cmd', '-cmd', '@SUM(1,1)', '\t=cmd', '\r=cmd']) {
      expect(toCsv([{ value: payload }])).toContain(`"'${payload.replaceAll('"', '""')}"`);
    }
  });
});
