//apps/web/src/features/trade-ins/trade-ins-api.ts
import { TradeInListResponseSchema, TradeInSchema } from '@erp/contracts';
import type {
  ApproveTradeInRequest,
  CancelTradeInRequest,
  RecordTradeInPayoutRequest,
  RejectTradeInRequest,
  RequestTradeInRequest,
  TradeIn,
  TradeInListResponse,
} from '@erp/contracts';
import { api } from '@/lib/api';

function query(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (value !== undefined && value !== '') params.set(key, String(value));
  return params.toString();
}

export interface TradeInListParams {
  page: number;
  pageSize: number;
  search: string;
  status: string;
  disposition: string;
  kind?: string | undefined;
  sortBy?: string | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
}

export const listTradeIns = (params: TradeInListParams): Promise<TradeInListResponse> =>
  api.get(
    `/trade-ins?${query({ ...params, sortOrder: params.sortBy ? params.sortOrder : undefined })}`,
    TradeInListResponseSchema,
  );

export const getTradeIn = (id: string): Promise<TradeIn> =>
  api.get(`/trade-ins/${id}`, TradeInSchema);

export const requestTradeIn = (values: RequestTradeInRequest): Promise<TradeIn> =>
  api.post('/trade-ins', values, TradeInSchema);

export const approveTradeIn = (id: string, values: ApproveTradeInRequest): Promise<TradeIn> =>
  api.post(`/trade-ins/${id}/approve`, values, TradeInSchema);

export const rejectTradeIn = (id: string, values: RejectTradeInRequest): Promise<TradeIn> =>
  api.post(`/trade-ins/${id}/reject`, values, TradeInSchema);

export const cancelTradeIn = (id: string, values: CancelTradeInRequest): Promise<TradeIn> =>
  api.post(`/trade-ins/${id}/cancel`, values, TradeInSchema);

export const recordTradeInPayout = (
  id: string,
  values: RecordTradeInPayoutRequest,
): Promise<TradeIn> => api.post(`/trade-ins/${id}/payout`, values, TradeInSchema);
