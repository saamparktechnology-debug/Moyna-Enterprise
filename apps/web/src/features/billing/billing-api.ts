//apps/web/src/features/billing/billing-api.ts
import { z } from 'zod';
import {
  InvoiceFreeServiceSchema,
  InvoiceListResponseSchema,
  InvoicePreviewSchema,
  InvoiceSchema,
  ServicePlanListResponseSchema,
  ServicePlanSchema,
} from '@erp/contracts';
import type {
  CancelInvoiceRequest,
  CompleteFreeServiceRequest,
  CreateInvoiceRequest,
  CreateServicePlanRequest,
  Invoice,
  InvoiceFreeService,
  InvoiceListResponse,
  InvoicePreview,
  IssueInvoiceRequest,
  ServicePlan,
  ServicePlanListResponse,
  UpdateInvoiceRequest,
  UpdateServicePlanRequest,
} from '@erp/contracts';
import { api } from '@/lib/api';

export interface InvoiceListParams {
  page: number;
  pageSize: number;
  search: string;
  status: string;
  type: string;
  /** Only invoices that sold something from this group, product category, or that this broker brought. */
  groupId?: string | undefined;
  categoryId?: string | undefined;
  brokerId?: string | undefined;
  /** One of `INVOICE_SORT_FIELDS`. Left out until the person picks a column. */
  sortBy?: string | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
}

function query(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== '') params.set(key, String(value));
  return params.toString();
}

export function listInvoices(params: InvoiceListParams): Promise<InvoiceListResponse> {
  return api.get(
    `/invoices?${query({ ...params, sortOrder: params.sortBy ? params.sortOrder : undefined })}`,
    InvoiceListResponseSchema,
  );
}

export function getInvoice(id: string): Promise<Invoice> {
  return api.get(`/invoices/${id}`, InvoiceSchema);
}

export function previewInvoice(values: CreateInvoiceRequest): Promise<InvoicePreview> {
  return api.post('/invoices/preview', values, InvoicePreviewSchema);
}

export function createInvoice(values: CreateInvoiceRequest): Promise<Invoice> {
  return api.post('/invoices', values, InvoiceSchema);
}

/** Adds or replaces the photo of the gift agreed on a draft invoice (JPEG or PNG). */
export function uploadGiftPhoto(id: string, file: File): Promise<Invoice> {
  return api.upload(
    `/invoices/${id}/gift-photo?${query({ fileName: file.name })}`,
    file,
    {},
    InvoiceSchema,
  );
}

export function deleteGiftPhoto(id: string): Promise<Invoice> {
  return api.delete(`/invoices/${id}/gift-photo`, InvoiceSchema);
}

export function downloadInvoiceGiftPhoto(id: string): Promise<Blob> {
  return api.download(`/invoices/${id}/gift-photo`);
}

export function updateInvoice(id: string, values: UpdateInvoiceRequest): Promise<Invoice> {
  return api.patch(`/invoices/${id}`, values, InvoiceSchema);
}

export function discardInvoice(id: string, rowVersion: number): Promise<unknown> {
  return api.post(`/invoices/${id}/discard`, { rowVersion }, z.unknown());
}

export function issueInvoice(id: string, values: IssueInvoiceRequest): Promise<Invoice> {
  return api.post(`/invoices/${id}/issue`, values, InvoiceSchema);
}

export function cancelInvoice(id: string, values: CancelInvoiceRequest): Promise<Invoice> {
  return api.post(`/invoices/${id}/cancel`, values, InvoiceSchema);
}

export function reissueInvoice(id: string, values: CancelInvoiceRequest): Promise<Invoice> {
  return api.post(`/invoices/${id}/reissue`, values, InvoiceSchema);
}

export function downloadInvoicePdf(id: string): Promise<Blob> {
  return api.download(`/invoices/${id}/pdf`);
}

export function listServicePlans(activeOnly = false): Promise<ServicePlanListResponse> {
  return api.get(
    activeOnly ? '/service-plans?activeOnly=true' : '/service-plans',
    ServicePlanListResponseSchema,
  );
}

export function createServicePlan(values: CreateServicePlanRequest): Promise<ServicePlan> {
  return api.post('/service-plans', values, ServicePlanSchema);
}

export function updateServicePlan(
  id: string,
  values: UpdateServicePlanRequest,
): Promise<ServicePlan> {
  return api.patch(`/service-plans/${id}`, values, ServicePlanSchema);
}

export function completeFreeService(
  invoiceId: string,
  serviceId: string,
  values: CompleteFreeServiceRequest,
): Promise<InvoiceFreeService> {
  return api.post(
    `/invoices/${invoiceId}/free-services/${serviceId}/complete`,
    values,
    InvoiceFreeServiceSchema,
  );
}
