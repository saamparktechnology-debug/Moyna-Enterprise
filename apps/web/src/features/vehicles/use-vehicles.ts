import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  DeliverVehicleRequest,
  UpdateVehicleFinanceRequest,
  UpdateVehicleInsuranceRequest,
  UpdateVehicleRegistrationRequest,
  VehicleSaleListQuery,
} from '@erp/contracts';
import {
  deliverVehicle,
  getVehicle,
  listVehicles,
  updateVehicleFinance,
  updateVehicleInsurance,
  updateVehicleRegistration,
} from './vehicles-api';

export const vehicleKeys = {
  all: ['vehicles'] as const,
  list: (query: VehicleSaleListQuery) => ['vehicles', 'list', query] as const,
  detail: (id: string) => ['vehicles', 'detail', id] as const,
};

export function useVehicles(query: VehicleSaleListQuery) {
  return useQuery({
    queryKey: vehicleKeys.list(query),
    queryFn: () => listVehicles(query),
    placeholderData: keepPreviousData,
  });
}

export function useVehicle(id: string | null) {
  return useQuery({
    queryKey: vehicleKeys.detail(id ?? ''),
    queryFn: () => getVehicle(id!),
    enabled: Boolean(id),
  });
}

export function useVehicleMutations() {
  const queryClient = useQueryClient();
  const refresh = (id: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: vehicleKeys.all }),
      queryClient.invalidateQueries({ queryKey: vehicleKeys.detail(id) }),
    ]);
  return {
    updateInsurance: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateVehicleInsuranceRequest }) =>
        updateVehicleInsurance(id, values),
      onSuccess: (_, { id }) => refresh(id),
    }),
    updateRegistration: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateVehicleRegistrationRequest }) =>
        updateVehicleRegistration(id, values),
      onSuccess: (_, { id }) => refresh(id),
    }),
    updateFinance: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateVehicleFinanceRequest }) =>
        updateVehicleFinance(id, values),
      onSuccess: (_, { id }) => refresh(id),
    }),
    deliver: useMutation({
      mutationFn: ({ id, values }: { id: string; values: DeliverVehicleRequest }) =>
        deliverVehicle(id, values),
      onSuccess: (_, { id }) => refresh(id),
    }),
  };
}
