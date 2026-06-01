import { useState, useEffect, useMemo } from 'react';
import Papa from 'papaparse';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
  CartesianGrid, Legend
} from 'recharts';
import { AlertTriangle, Download, RefreshCw, Filter } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import type { ServiceNowTicket, QualityResult, DashboardStats } from './types';
import { evaluateTicket, calculateStats, getUniqueValues } from './utils/quality';
import './App.css';

const CSV_PATH = '/data/tickets.csv';

const COLORS = {
  good: '#22c55e',
  medium: '#eab308',
  poor: '#ef4444',
  primary: '#3b82f6',
};

export default function ServiceNowQualityDashboard() {
  const [allResults, setAllResults] = useState<QualityResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('All');
  const [selectedPriority, setSelectedPriority] = useState<string>('All');
  const [selectedState, setSelectedState] = useState<string>('All');
  const [minQuality, setMinQuality] = useState(0);
  const [onlyResolved, setOnlyResolved] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<QualityResult | null>(null);

  // Load & evaluate CSV on mount
  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(CSV_PATH);
      if (!response.ok) throw new Error(`Failed to load ${CSV_PATH}`);
      const csvText = await response.text();

      const parsed = Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (h: string) => h.trim(),
      });

      const tickets: ServiceNowTicket[] = (parsed.data as any[]).map((row) => ({
        number: row.number || '',
        short_description: row.short_description || '',
        description: row.description || '',
        state: row.state || '',
        priority: row.priority || '',
        assignment_group: row.assignment_group || '',
        assigned_to: row.assigned_to || '',
        opened_at: row.opened_at || '',
        closed_at: row.closed_at || '',
        resolved_at: row.resolved_at || '',
        work_notes: row.work_notes || '',
        sla_due: row.sla_due || '',
        made_sla: (row.made_sla || '').toString().toLowerCase(),
      }));

      const results = tickets
        .filter(t => t.number) // skip empty rows
        .map(evaluateTicket);

      setAllResults(results);
    } catch (err: any) {
      setError(err.message || 'Failed to load CSV');
      setAllResults([]);
    } finally {
      setLoading(false);
    }
  }

  // Unique filter options
  const groups = useMemo(() => ['All', ...getUniqueValues(allResults.map(r => r.ticket), 'assignment_group')], [allResults]);
  const priorities = useMemo(() => ['All', ...getUniqueValues(allResults.map(r => r.ticket), 'priority')], [allResults]);
  const states = useMemo(() => ['All', ...getUniqueValues(allResults.map(r => r.ticket), 'state')], [allResults]);

  // Filtered + sorted results
  const filteredResults = useMemo(() => {
    return allResults
      .filter(r => {
        const t = r.ticket;
        const matchesSearch =
          !searchTerm ||
          t.number.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.short_description.toLowerCase().includes(searchTerm.toLowerCase()) ||
          t.assigned_to.toLowerCase().includes(searchTerm.toLowerCase());

        const matchesGroup = selectedGroup === 'All' || t.assignment_group === selectedGroup;
        const matchesPriority = selectedPriority === 'All' || t.priority === selectedPriority;
        const matchesState = selectedState === 'All' || t.state === selectedState;
        const meetsQuality = r.qualityScore >= minQuality;
        const isResolved = !onlyResolved || t.state === 'Resolved' || t.state === 'Closed';

        return matchesSearch && matchesGroup && matchesPriority && matchesState && meetsQuality && isResolved;
      })
      .sort((a, b) => b.qualityScore - a.qualityScore);
  }, [allResults, searchTerm, selectedGroup, selectedPriority, selectedState, minQuality, onlyResolved]);

  const stats: DashboardStats = useMemo(() => calculateStats(filteredResults), [filteredResults]);

  // Chart data
  const qualityDistribution = useMemo(() => {
    const buckets = [
      { range: '90-100', count: 0 },
      { range: '80-89', count: 0 },
      { range: '70-79', count: 0 },
      { range: '60-69', count: 0 },
      { range: '<60', count: 0 },
    ];
    filteredResults.forEach(r => {
      const s = r.qualityScore;
      if (s >= 90) buckets[0].count++;
      else if (s >= 80) buckets[1].count++;
      else if (s >= 70) buckets[2].count++;
      else if (s >= 60) buckets[3].count++;
      else buckets[4].count++;
    });
    return buckets;
  }, [filteredResults]);

  const slaData = useMemo(() => {
    const breached = filteredResults.filter(r => r.slaBreached).length;
    const compliant = filteredResults.length - breached;
    return [
      { name: 'SLA Compliant', value: compliant, color: COLORS.good },
      { name: 'SLA Breached', value: breached, color: COLORS.poor },
    ];
  }, [filteredResults]);

  const worknotesData = useMemo(() => {
    const missing = filteredResults.filter(r => !r.worknotesPresent).length;
    return [
      { name: 'Worknotes Present', value: filteredResults.length - missing, color: COLORS.good },
      { name: 'Missing Worknotes', value: missing, color: COLORS.poor },
    ];
  }, [filteredResults]);

  function exportCSV() {
    if (filteredResults.length === 0) return;

    const headers = [
      'number', 'quality_score', 'completeness', 'field_accuracy',
      'worknotes_present', 'sla_breached', 'state', 'priority', 'assignment_group', 'assigned_to'
    ];
    const rows = filteredResults.map(r => [
      r.ticket.number,
      r.qualityScore,
      r.completeness,
      r.fieldAccuracy,
      r.worknotesPresent ? 'Yes' : 'No',
      r.slaBreached ? 'Yes' : 'No',
      r.ticket.state,
      r.ticket.priority,
      r.ticket.assignment_group,
      r.ticket.assigned_to,
    ]);

    const csvContent = [headers, ...rows]
      .map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sn-quality-export-${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function resetFilters() {
    setSearchTerm('');
    setSelectedGroup('All');
    setSelectedPriority('All');
    setSelectedState('All');
    setMinQuality(0);
    setOnlyResolved(false);
  }

  function getScoreColor(score: number) {
    if (score >= 85) return COLORS.good;
    if (score >= 65) return COLORS.medium;
    return COLORS.poor;
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <RefreshCw className="spin" size={32} />
        <p>Loading ServiceNow ticket data...</p>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <header className="header">
        <div className="header-content">
          <div>
            <h1>ServiceNow Ticket Data Quality</h1>
            <p className="subtitle">Offline dashboard • Support Teams &amp; Managers</p>
          </div>
          <div className="header-actions">
            <button onClick={loadData} className="btn secondary">
              <RefreshCw size={16} /> Reload Data
            </button>
            <button onClick={exportCSV} disabled={filteredResults.length === 0} className="btn primary">
              <Download size={16} /> Export CSV
            </button>
          </div>
        </div>
        <div className="data-source">
          Data source: <code>{CSV_PATH}</code> (replace with your ServiceNow export)
        </div>
      </header>

      {error && (
        <div className="error-banner">
          <AlertTriangle size={18} /> {error} — Using sample data for demo.
        </div>
      )}

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-value">{stats.totalTickets}</div>
          <div className="kpi-label">Tickets Analyzed</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-value">{stats.resolvedTickets}</div>
          <div className="kpi-label">Resolved / Closed</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-value" style={{ color: getScoreColor(stats.avgQualityScore) }}>
            {stats.avgQualityScore}
          </div>
          <div className="kpi-label">Avg Quality Score</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-value">{stats.highQualityCount}</div>
          <div className="kpi-label">High Quality (≥85)</div>
        </div>
        <div className="kpi-card warning">
          <div className="kpi-value">{stats.slaBreachCount}</div>
          <div className="kpi-label">SLA Breaches</div>
        </div>
        <div className="kpi-card warning">
          <div className="kpi-value">{stats.missingWorknotesCount}</div>
          <div className="kpi-label">Missing Worknotes</div>
        </div>
      </div>

      {/* Filters */}
      <div className="filters">
        <div className="filter-group">
          <label><Filter size={14} /> Search</label>
          <input
            type="text"
            placeholder="Ticket #, description, assignee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label>Team</label>
          <select value={selectedGroup} onChange={(e) => setSelectedGroup(e.target.value)}>
            {groups.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>

        <div className="filter-group">
          <label>Priority</label>
          <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)}>
            {priorities.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>

        <div className="filter-group">
          <label>State</label>
          <select value={selectedState} onChange={(e) => setSelectedState(e.target.value)}>
            {states.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="filter-group">
          <label>Min Quality: {minQuality}</label>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={minQuality}
            onChange={(e) => setMinQuality(Number(e.target.value))}
          />
        </div>

        <div className="filter-group checkbox">
          <label>
            <input
              type="checkbox"
              checked={onlyResolved}
              onChange={(e) => setOnlyResolved(e.target.checked)}
            />
            Only Resolved Tickets
          </label>
        </div>

        <button onClick={resetFilters} className="btn reset">Reset Filters</button>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="chart-card">
          <h3>Quality Score Distribution</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={qualityDistribution}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="range" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill={COLORS.primary} radius={4} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card">
          <h3>SLA Compliance</h3>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={slaData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {slaData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card">
          <h3>Work Notes Compliance</h3>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={worknotesData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={80}
                label
              >
                {worknotesData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Results Table */}
      <div className="table-section">
        <div className="table-header">
          <h3>Tickets ({filteredResults.length} shown)</h3>
          <span className="results-count">
            Avg score in view: {stats.avgQualityScore}
          </span>
        </div>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Description</th>
                <th>Team</th>
                <th>Priority</th>
                <th>State</th>
                <th>Quality</th>
                <th>Issues</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredResults.length === 0 && (
                <tr><td colSpan={8} className="no-results">No tickets match current filters.</td></tr>
              )}
              {filteredResults.map((result) => {
                const t = result.ticket;
                return (
                  <tr key={t.number} onClick={() => setSelectedTicket(result)} className="clickable-row">
                    <td><strong>{t.number}</strong></td>
                    <td className="desc">{t.short_description}</td>
                    <td>{t.assignment_group}</td>
                    <td>P{t.priority}</td>
                    <td>
                      <span className={`state ${t.state.toLowerCase().replace(/\s+/g, '-')}`}>
                        {t.state}
                      </span>
                    </td>
                    <td>
                      <span
                        className="score-pill"
                        style={{ backgroundColor: getScoreColor(result.qualityScore) + '22', color: getScoreColor(result.qualityScore) }}
                      >
                        {result.qualityScore}
                      </span>
                    </td>
                    <td>
                      <div className="issues">
                        {!result.worknotesPresent && <span className="badge bad">No worknotes</span>}
                        {result.slaBreached && <span className="badge bad">SLA breach</span>}
                        {result.missingFields.length > 0 && <span className="badge warn">{result.missingFields.length} missing</span>}
                      </div>
                    </td>
                    <td><button className="btn tiny">Details</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rules Reference */}
      <div className="rules-section">
        <h3>Hard-Coded Data Quality Rules</h3>
        <ul>
          <li><strong>Mandatory Worknotes</strong> — Work notes must contain at least 15 characters.</li>
          <li><strong>SLA Compliance</strong> — <code>made_sla</code> must be true (no breach).</li>
          <li><strong>Completeness</strong> — Presence of key fields: short_description, description, priority, assignment_group, assigned_to, dates, work_notes.</li>
          <li><strong>Field Accuracy</strong> — Valid priority (1-5), recognized state, logical dates (resolved ≥ opened), valid SLA due date.</li>
          <li><strong>Done Definition</strong> — Tickets with state "Resolved" or "Closed".</li>
        </ul>
        <p className="note">Rules are implemented in <code>src/utils/quality.ts</code>. Update there when your guideline PDF changes.</p>
      </div>

      {/* Ticket Detail Modal */}
      {selectedTicket && (
        <div className="modal-overlay" onClick={() => setSelectedTicket(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <button className="close" onClick={() => setSelectedTicket(null)}>×</button>
            <h2>{selectedTicket.ticket.number}</h2>
            <p className="modal-desc">{selectedTicket.ticket.short_description}</p>

            <div className="modal-scores">
              <div>Quality Score: <strong style={{ color: getScoreColor(selectedTicket.qualityScore) }}>{selectedTicket.qualityScore}</strong></div>
              <div>Completeness: <strong>{selectedTicket.completeness}%</strong></div>
              <div>Field Accuracy: <strong>{selectedTicket.fieldAccuracy}%</strong></div>
            </div>

            <div className="modal-details">
              <div><strong>State:</strong> {selectedTicket.ticket.state}</div>
              <div><strong>Priority:</strong> P{selectedTicket.ticket.priority}</div>
              <div><strong>Team:</strong> {selectedTicket.ticket.assignment_group}</div>
              <div><strong>Assignee:</strong> {selectedTicket.ticket.assigned_to || 'Unassigned'}</div>
              <div><strong>Opened:</strong> {selectedTicket.ticket.opened_at ? format(parseISO(selectedTicket.ticket.opened_at), 'yyyy-MM-dd HH:mm') : '—'}</div>
              <div><strong>Resolved:</strong> {selectedTicket.ticket.resolved_at ? format(parseISO(selectedTicket.ticket.resolved_at), 'yyyy-MM-dd HH:mm') : '—'}</div>
            </div>

            <div>
              <strong>Work Notes:</strong>
              <pre className="worknotes">{selectedTicket.ticket.work_notes || '(empty)'}</pre>
            </div>

            {selectedTicket.issues.length > 0 && (
              <div className="issues-list">
                <strong>Detected Issues:</strong>
                <ul>
                  {selectedTicket.issues.map((issue, i) => <li key={i}>{issue}</li>)}
                </ul>
              </div>
            )}

            <button onClick={() => setSelectedTicket(null)} className="btn primary full">Close</button>
          </div>
        </div>
      )}

      <footer>
        100% offline • Data never leaves your machine • Built for ServiceNow support teams
      </footer>
    </div>
  );
}
