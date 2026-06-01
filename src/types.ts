export interface ServiceNowTicket {
  number: string;
  short_description: string;
  description: string;
  state: string;
  priority: string; // "1" Critical ... "5" Planning
  assignment_group: string;
  assigned_to: string;
  opened_at: string;
  closed_at: string;
  resolved_at: string;
  work_notes: string;
  sla_due: string;
  made_sla: string; // "true" | "false"
}

export interface QualityResult {
  ticket: ServiceNowTicket;
  qualityScore: number; // 0-100
  completeness: number; // 0-100
  fieldAccuracy: number; // 0-100
  worknotesPresent: boolean;
  slaBreached: boolean;
  missingFields: string[];
  issues: string[];
}

export interface DashboardStats {
  totalTickets: number;
  resolvedTickets: number;
  avgQualityScore: number;
  avgCompleteness: number;
  slaBreachCount: number;
  missingWorknotesCount: number;
  highQualityCount: number; // score >= 85
}
