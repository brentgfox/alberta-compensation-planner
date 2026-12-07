# Alberta Compensation Planner

A local, single-user total compensation forecasting dashboard using the official Government of Alberta components and design tokens. An independent planning tool, not an official government service.

Original application code is [MIT licensed](LICENSE). Third-party packages retain their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md).

## Run locally

From this directory in PowerShell:

```powershell
.\Start.ps1
```

Open **http://127.0.0.1:5173**. The server binds to loopback only. Keep the terminal open; press Ctrl+C to stop. If PowerShell blocks scripts, use an execution-policy setting approved for your environment rather than changing the machine-wide policy.

`Start.ps1` uses the project-local, checksum-verified Node 22.16 runtime in `.tools` if present, or an installed compatible Node runtime. It installs locked dependencies if absent, builds, and serves the production bundle. The local runtime is not committed or redistributed as application source.

For development:

```powershell
.\Start.ps1 -Development
```

If using your own Node installation, the equivalent commands are `npm ci`, `npm run build`, and `npm run preview`.

## Demo walkthrough

1. **Overview:** inspect the five-year employer cost, FTE trajectory, cost mix and detailed annual/monthly results.
2. Select **Compensation pressure** in the active scenario selector, then **Hiring restraint** to see the dashboard recalculate.
3. **Scenarios:** compare alternatives, clone a scenario, override drivers and run low/base/high sensitivity.
4. **Workforce:** edit role cohorts, headcount, funded positions, salaries and planned additions.
5. **Assumptions:** review growth, benefits, pension, WCB, pay-element classifications and year-specific CPP/CPP2/EI inputs.
6. **Market benchmarks:** enter sourced salary ranges. Demo ranges are illustrative, not researched Alberta market evidence.
7. **Save model** persists the full model to this browser. **Export model** downloads a JSON backup. **Data & methodology** offers CSV exports/import previews and JSON restore.

No login, cloud database, telemetry, payroll connection or external market feed is included. The app does not fetch live rates. Clearing browser storage removes saves; JSON backups are the portable recovery mechanism. Browser storage is not encrypted, so use cohort-level synthetic or non-sensitive information. Do not enter real personal payroll records.

## Model conventions

- 60 monthly periods. Reporting can group by calendar year or Alberta April-March fiscal year, with partial years explicitly labelled.
- Separate people from FTE. Salaries scale with FTE fraction; statutory ceilings and fixed benefits are per person.
- Opening headcount is the first month's snapshot. From the second month, apply deterministic expected attrition, fill due vacancies, then add scheduled expansion hires. Delay zero allows immediate filling, including opening vacancies. Expansion adds funded positions; replacement does not.
- Annual new positions are spread evenly from the configured month offset. The hiring multiplier affects expansion only. Replacement-delay edits affect only newly created vacancies.
- Annual COLA and merit compound separately each January after the opening month. Fixed benefits inflate each January. Bonus and allowances are accrued evenly, not modelled as cash disbursements.
- CPP subtracts one-twelfth of the annual basic exemption from eligible monthly earnings, then applies the remaining annual cap. CPP2 uses cumulative per-person pensionable earnings above YMPE up to YAMPE. EI uses per-person insurable earnings and the employer multiplier. Eligibility and pay-element classification are explicit.
- Each hire group maintains its own calendar-year earnings and contributions. Departures reduce group weights without resetting remaining workers' caps. January resets caps independently of fiscal reporting.
- A midyear forecast requires opening YTD amounts per person in every cohort. For heterogeneous opening YTD histories, split the opening workforce into additional cohorts.
- Pension and WCB rates and earnings ceilings are employer assumptions; zero ceiling means uncapped. Demo rates are not official public-service pension or WCB assessments.
- Fixed benefits are per person, including part-time workers. Earnings-based benefits use base pay.
- Round per-person monthly amounts to cents before multiplying by expected people, then round each cohort/month cost component. Aggregates sum rounded components.
- Annualized cost/FTE = five-year cost / 5 / average monthly FTE. Budget grows on forecast anniversaries, is spread evenly over months and remains a portfolio envelope.
- Scenarios inherit baseline inputs except explicit effective-dated driver overrides. Sensitivity reruns the same calculation engine; it is not probabilistic.

## Statutory source register

Published 2026 and 2027 values were checked against these CRA tables on December 7, 2026:

- [CPP rates, ceilings and exemptions](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/canada-pension-plan-cpp/cpp-contribution-rates-maximums-exemptions.html)
- [CPP2 rates and ceilings](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/calculating-deductions/making-deductions/second-additional-cpp-contribution-rates-maximums.html)
- [EI rates and ceilings](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/employment-insurance-ei/ei-premium-rates-maximums.html)

Years without an explicit table carry forward the latest previous inputs and display forecast-assumption warnings. User-edited tables are labelled assumptions. The published 2027 base CPP rate differs from 2026; the app retains the actual year-specific values rather than assuming a constant rate.

Review all parameters for your intended use. This is a budgeting model, not payroll processing, tax advice, a pension valuation, or a determination of legal contribution eligibility.

## Design and accessibility

[Government of Alberta design system](https://design.alberta.ca/) React wrappers, web components and official CSS tokens are bundled locally. Native dense-table editors and responsive workspace layouts supplement the components. Remote font imports and embedded remote font faces are removed at build time; a system sans-serif fallback avoids Adobe/Google font requests and licensed-font redistribution. The custom abstract mark is not the official government wordmark.

Charts have accompanying data tables. Controls have accessible labels, visible keyboard focus and non-colour-only indicators. WCAG 2.2 AA is a target, not a claim of independent certification.

## Validate

With the Node runtime on PATH:

```powershell
npm test
npm run build
npx playwright test
```

Unit tests cover contribution thresholds and caps, year resets, part-time versus headcount, hire/exit histories, scenario independence, sensitivity and interchange failures. Browser tests use an independently launched browser against the running local app and do not alter the user's demo browser session. Playwright may require `npx playwright install chromium` on a new computer.

## Project layout

- `src/model.ts`, `src/demo.ts`: validated data structures and labelled synthetic data.
- `src/engine.ts`: pure monthly forecasting and sensitivity calculations.
- `src/io.ts`: validated local persistence and CSV/JSON interchange.
- `src/App.tsx`, page modules, `src/ui.tsx`, `src/charts.tsx`: interface.
- `src/*.test.ts`, `tests/`: focused calculation, interchange and browser checks.

No Monte Carlo simulations, live salary surveys, individual net-pay tax calculations, cloud hosting or multi-user access are included.
