import { apiClient } from './client';

// Project billing (sprint 15, projects-api internal/http/handlers/billing.go). Treasury owns the
// invoices; projects-api creates them over S2S (treasury approves them, the firm sends them from
// treasury) and keeps only their ids.

/** A decimal string or a number: treasury sends money either way. Read with moneyOf. */
export type MoneyValue = number | string;

export type ProjectBillingType = 'fixed' | 'time_and_materials' | 'retainer' | 'non_billable' | '';

/** A treasury invoice as projects-api passes it on. */
export interface Invoice {
  id: string;
  invoice_number: string;
  status: string;
  payment_status: string;
  currency: string;
  total_amount: MoneyValue;
  amount_paid: MoneyValue;
  amount_due: MoneyValue;
  invoice_date: string;
  due_date: string;
  reference_type?: string;
  reference_id?: string;
  is_overdue: boolean;
  public_url?: string;
}

export interface BillingTerms {
  billing_type: ProjectBillingType;
  currency: string;
  contract_value?: number;
  hourly_rate?: string;
  retainer_amount?: string;
  retainer_hours?: number;
  retainer_rollover: boolean;
  client_id?: string;
  client_name?: string;
  cost_center_id?: string;
}

export interface MilestoneBilling {
  id: string;
  name: string;
  status: string;
  amount?: string;
  amount_pct?: number;
  /** What an invoice would charge now. */
  bill_amount?: string;
  invoice_id?: string;
  invoice_number?: string;
  invoice?: Invoice;
}

export interface BillingOverview {
  terms: BillingTerms;
  milestones: MilestoneBilling[];
  invoices: Invoice[];
  invoices_total: number;
  unbilled_hours?: number;
  unbilled_estimate?: string;
  treasury_unavailable: boolean;
  erp_unavailable: boolean;
  /** One month of a retainer with an hours allowance (the month asked, else the current one). */
  retainer_usage?: RetainerUsage;
  /** ERP or treasury could not answer for the retainer usage. */
  retainer_unavailable?: boolean;
}

/**
 * A retainer month's hours (projects-api billing/retainer.go). On the overview used_hours is all
 * approved billable time of the month; on an invoice answer it is the time the invoice reserved.
 */
export interface RetainerUsage {
  month: string;
  allowance_hours: number;
  rollover_hours: number;
  used_hours: number;
  overage_hours: number;
  /** The overage at the hourly rate; absent without a rate or overage. */
  overage_estimate?: string;
  /** Invoice answer only: the overage line was added. */
  overage_billed?: boolean;
  /** Approved billable time of the month no invoice holds yet. */
  unbilled_hours: number;
  month_ended: boolean;
  /** The month's live retainer invoice. */
  invoice?: Invoice;
  note?: string;
}

export interface RetainerInvoiceResult {
  invoice: Invoice;
  entries?: number;
  hours?: number;
  warning?: string;
  retainer?: RetainerUsage;
}

/** One or the other; both null clears the price. */
export interface MilestonePriceInput {
  amount: string | null;
  amount_pct: number | null;
}

export interface TimeInvoiceResult {
  invoice: Invoice;
  entries?: number;
  hours?: number;
  warning?: string;
}

/** treasury-ui, where the invoices live (the same variable the financials page and app switcher read). */
export const TREASURY_UI = process.env.NEXT_PUBLIC_TREASURY_UI_URL ?? 'https://books.codevertexafrica.com';

const base = (orgSlug: string, projectId: string) => `/api/v1/${orgSlug}/projects/${projectId}/billing`;

export const billingApi = {
  /** month (YYYY-MM) picks the retainer usage month; the server defaults to the current one. */
  overview: (orgSlug: string, projectId: string, month?: string) =>
    apiClient.get<BillingOverview>(month ? `${base(orgSlug, projectId)}?month=${encodeURIComponent(month)}` : base(orgSlug, projectId)),
  setMilestonePrice: (orgSlug: string, projectId: string, milestoneId: string, body: MilestonePriceInput) =>
    apiClient.put<MilestoneBilling>(`${base(orgSlug, projectId)}/milestones/${milestoneId}`, body),
  invoiceMilestone: (orgSlug: string, projectId: string, milestoneId: string) =>
    apiClient.post<Invoice>(`${base(orgSlug, projectId)}/milestones/${milestoneId}/invoice`),
  invoiceTime: (orgSlug: string, projectId: string, body: { from: string; to: string }) =>
    apiClient.post<TimeInvoiceResult>(`${base(orgSlug, projectId)}/time-invoice`, body),
  invoiceRetainer: (orgSlug: string, projectId: string, body: { month: string }) =>
    apiClient.post<RetainerInvoiceResult>(`${base(orgSlug, projectId)}/retainer-invoice`, body),
};
