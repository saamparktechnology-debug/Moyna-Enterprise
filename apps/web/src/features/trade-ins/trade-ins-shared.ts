//apps/web/src/features/trade-ins/trade-ins-shared.ts
export const STATUS_TEXT: Record<string, string> = {
  PENDING: 'Waiting for approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Withdrawn',
};

export const DISPOSITION_TEXT: Record<string, string> = {
  RESALE: 'Keep for resale',
  PARTS: 'Dismantle into parts',
  SCRAP: 'Scrap',
};
