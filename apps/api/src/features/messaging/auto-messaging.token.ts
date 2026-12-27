import type { AuthContext } from '../auth/auth.types.js';

export const AUTO_MESSAGING_HOOK = Symbol('AUTO_MESSAGING_HOOK');

export interface AutoMessagingHook {
  tryAutoSendDocument(auth: AuthContext, kind: 'INVOICE' | 'RECEIPT', id: string): Promise<void>;
  deliverPendingDocumentsForCustomer?(
    branchId: string,
    customerId: string | null,
    phone: string,
  ): Promise<void>;
}
