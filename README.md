# ServiceNow Ticket Data Quality Dashboard

A fully offline React dashboard that analyzes ServiceNow ticket data quality from a local CSV file.

## Features

- **100% local & offline** — No data leaves your machine
- Loads CSV from fixed path (`/public/data/tickets.csv`)
- Hard-coded data quality rules:
  - Mandatory worknotes (≥15 characters)
  - SLA compliance (`made_sla` = true)
  - Completeness of key fields
  - Basic field accuracy (valid priorities, logical dates, etc.)
- "Done" definition = tickets with state **Resolved** or **Closed**
- Interactive filters (team, priority, state, quality threshold, search)
- KPI cards + charts (quality distribution, SLA compliance, worknotes compliance)
- Detailed ticket view with issues highlighted
- Export filtered results to CSV
- Professional dark theme suitable for support teams and managers

## Getting Started

### 1. Install dependencies
```bash
npm install
```

### 2. Add your ServiceNow export
Replace the sample file with your own:

```
public/data/tickets.csv
```

**Required columns** (standard ServiceNow incident fields):
- `number`
- `short_description`
- `description`
- `state`
- `priority`
- `assignment_group`
- `assigned_to`
- `opened_at`
- `closed_at`
- `resolved_at`
- `work_notes`
- `sla_due`
- `made_sla` (true/false)

The app is resilient to extra columns.

### 3. Run the dashboard
```bash
npm run dev
```

Open http://localhost:5173

### 4. Build for production
```bash
npm run build
```

The `dist/` folder can be served by any static web server (or opened directly for offline use).

## Customizing Rules

All quality logic lives in:

```
src/utils/quality.ts
```

Update the `evaluateTicket` function when your internal guidelines change.

## Sample Data

A realistic sample CSV with 12 tickets (mix of good and poor quality) is included for demo purposes.

## Tech Stack

- React 19 + TypeScript
- Vite
- PapaParse (CSV)
- Recharts (visualizations)
- date-fns + lucide-react

## License

MIT — feel free to adapt for your team.
