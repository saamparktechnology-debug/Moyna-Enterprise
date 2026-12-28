import { VehicleSaleListResponseSchema, VehicleSaleSchema } from '@erp/contracts';
import type {
  DeliverVehicleRequest,
  UpdateVehicleFinanceRequest,
  UpdateVehicleInsuranceRequest,
  UpdateVehicleRegistrationRequest,
  VehicleSale,
  VehicleSaleListQuery,
  VehicleSaleListResponse,
} from '@erp/contracts';
import { api } from '@/lib/api';

export function listVehicles(query: VehicleSaleListQuery = {}): Promise<VehicleSaleListResponse> {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.search) params.set('search', query.search);
  if (query.deliveryStatus) params.set('deliveryStatus', query.deliveryStatus);
  if (query.insuranceStatus) params.set('insuranceStatus', query.insuranceStatus);
  if (query.registrationStatus) params.set('registrationStatus', query.registrationStatus);
  if (query.financeType) params.set('financeType', query.financeType);
  const qs = params.toString();
  return api.get(qs ? `/vehicles?${qs}` : '/vehicles', VehicleSaleListResponseSchema);
}

export function getVehicle(id: string): Promise<VehicleSale> {
  return api.get(`/vehicles/${id}`, VehicleSaleSchema);
}

export function updateVehicleInsurance(
  id: string,
  values: UpdateVehicleInsuranceRequest,
): Promise<VehicleSale> {
  return api.patch(`/vehicles/${id}/insurance`, values, VehicleSaleSchema);
}

export function updateVehicleRegistration(
  id: string,
  values: UpdateVehicleRegistrationRequest,
): Promise<VehicleSale> {
  return api.patch(`/vehicles/${id}/registration`, values, VehicleSaleSchema);
}

export function updateVehicleFinance(
  id: string,
  values: UpdateVehicleFinanceRequest,
): Promise<VehicleSale> {
  return api.patch(`/vehicles/${id}/finance`, values, VehicleSaleSchema);
}

export function deliverVehicle(
  id: string,
  values: DeliverVehicleRequest,
): Promise<VehicleSale> {
  return api.post(`/vehicles/${id}/deliver`, values, VehicleSaleSchema);
}

export function downloadRegistrationPdf(id: string): Promise<Blob> {
  return api.download(`/vehicles/${id}/registration-pdf`);
}
