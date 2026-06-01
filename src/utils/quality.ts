import type { ServiceNowTicket, QualityResult, DashboardStats } from '../types';

// Hard-coded data quality rules for ServiceNow tickets
// Based on: Completeness, Field Accuracy, Mandatory Worknotes, SLA Compliance

const KEY_FIELDS: (keyof ServiceNowTicket)[] = [
  'short_description',
  'description',
  'priority',
  'assignment_group',
  'assigned_to',
  'opened_at',
  'resolved_at',
  'work_notes',
];

const VALID_STATES = ['New', 'In Progress', 'On Hold', 'Resolved', 'Closed', 'Cancelled'];
const VALID_PRIORITIES = ['1', '2', '3', '4', '5'];

export function evaluateTicket(ticket: ServiceNowTicket): QualityResult {
  const issues: string[] = [];
  const missingFields: string[] = [];

  // 1. Completeness
  let presentCount = 0;
  for (const field of KEY_FIELDS) {
    const value = ticket[field]?.trim?.() ?? '';
    if (value.length > 0) {
      presentCount++;
    } else {
      missingFields.push(field);
    }
  }
  const completeness = Math.round((presentCount / KEY_FIELDS.length) * 100);

  // 2. Field Accuracy (basic validations)
  let accuracyIssues = 0;

  // Priority validation
  if (!VALID_PRIORITIES.includes(ticket.priority)) {
    accuracyIssues++;
    issues.push('Invalid priority value');
  }

  // State validation
  if (!VALID_STATES.includes(ticket.state)) {
    accuracyIssues++;
    issues.push('Unrecognized state');
  }

  // Date logic for resolved tickets
  const isResolved = ticket.state === 'Resolved' || ticket.state === 'Closed';
  if (isResolved) {
    if (ticket.resolved_at && ticket.opened_at) {
      const opened = new Date(ticket.opened_at);
      const resolved = new Date(ticket.resolved_at);
      if (resolved < opened) {
        accuracyIssues++;
        issues.push('Resolved date before opened date');
      }
    }
  }

  // SLA due date format check
  if (ticket.sla_due && isNaN(Date.parse(ticket.sla_due))) {
    accuracyIssues++;
    issues.push('Invalid SLA due date');
  }

  const fieldAccuracy = Math.max(0, Math.round(100 - accuracyIssues * 25));

  // 3. Mandatory Worknotes
  const worknotesPresent = ticket.work_notes.trim().length >= 15;
  if (!worknotesPresent) {
    issues.push('Missing or insufficient work notes');
  }

  // 4. SLA Compliance (core rule)
  const madeSla = ticket.made_sla.toLowerCase() === 'true';
  const slaBreached = !madeSla;
  if (slaBreached) {
    issues.push('SLA breached');
  }

  // Overall quality score (weighted)
  // 40% completeness + 25% accuracy + 20% worknotes + 15% SLA
  let score = Math.round(
    completeness * 0.40 +
    fieldAccuracy * 0.25 +
    (worknotesPresent ? 100 : 0) * 0.20 +
    (slaBreached ? 0 : 100) * 0.15
  );

  // Clamp 0-100
  score = Math.max(0, Math.min(100, score));

  return {
    ticket,
    qualityScore: score,
    completeness,
    fieldAccuracy,
    worknotesPresent,
    slaBreached,
    missingFields,
    issues,
  };
}

export function calculateStats(results: QualityResult[]): DashboardStats {
  if (results.length === 0) {
    return {
      totalTickets: 0,
      resolvedTickets: 0,
      avgQualityScore: 0,
      avgCompleteness: 0,
      slaBreachCount: 0,
      missingWorknotesCount: 0,
      highQualityCount: 0,
    };
  }

  const resolved = results.filter(r => 
    r.ticket.state === 'Resolved' || r.ticket.state === 'Closed'
  );

  const totalQuality = results.reduce((sum, r) => sum + r.qualityScore, 0);
  const totalCompleteness = results.reduce((sum, r) => sum + r.completeness, 0);

  return {
    totalTickets: results.length,
    resolvedTickets: resolved.length,
    avgQualityScore: Math.round(totalQuality / results.length),
    avgCompleteness: Math.round(totalCompleteness / results.length),
    slaBreachCount: results.filter(r => r.slaBreached).length,
    missingWorknotesCount: results.filter(r => !r.worknotesPresent).length,
    highQualityCount: results.filter(r => r.qualityScore >= 85).length,
  };
}

export function getUniqueValues<T extends keyof ServiceNowTicket>(
  tickets: ServiceNowTicket[],
  field: T
): string[] {
  const set = new Set<string>();
  tickets.forEach(t => {
    const val = t[field]?.trim();
    if (val) set.add(val);
  });
  return Array.from(set).sort();
}
