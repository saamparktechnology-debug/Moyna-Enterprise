//apps/web/src/features/trade-ins/use-trade-ins.ts
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ApproveTradeInRequest,
  CancelTradeInRequest,
  RecordTradeInPayoutRequest,
  RejectTradeInRequest,
  RequestTradeInRequest,
} from '@erp/contracts';
import {
  approveTradeIn,
  cancelTradeIn,
  getTradeIn,
  listTradeIns,
  recordTradeInPayout,
  rejectTradeIn,
  requestTradeIn,
} from './trade-ins-api';
import type { TradeInListParams } from './trade-ins-api';

const KEY = 'trade-ins';

export const useTradeIns = (params: TradeInListParams) =>
  useQuery({
    queryKey: [KEY, 'list', params],
    queryFn: () => listTradeIns(params),
    placeholderData: keepPreviousData,
  });

export const useTradeIn = (id: string) =>
  useQuery({ queryKey: [KEY, 'one', id], queryFn: () => getTradeIn(id) });

export function useTradeInMutations() {
  const queryClient = useQueryClient();
  // Approving takes stock in and money in, so lists of invoices, payments and stock may all change.
  const refresh = () =>
    Promise.all(
      [KEY, 'invoices', 'payments', 'stock', 'serial-units'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
  return {
    request: useMutation({
      mutationFn: (values: RequestTradeInRequest) => requestTradeIn(values),
      onSuccess: refresh,
    }),
    approve: useMutation({
      mutationFn: ({ id, values }: { id: string; values: ApproveTradeInRequest }) =>
        approveTradeIn(id, values),
      onSuccess: refresh,
    }),
    reject: useMutation({
      mutationFn: ({ id, values }: { id: string; values: RejectTradeInRequest }) =>
        rejectTradeIn(id, values),
      onSuccess: refresh,
    }),
    payout: useMutation({
      mutationFn: ({ id, values }: { id: string; values: RecordTradeInPayoutRequest }) =>
        recordTradeInPayout(id, values),
      onSuccess: refresh,
    }),
    cancel: useMutation({
      mutationFn: ({ id, values }: { id: string; values: CancelTradeInRequest }) =>
        cancelTradeIn(id, values),
      onSuccess: refresh,
    }),
  };
}
