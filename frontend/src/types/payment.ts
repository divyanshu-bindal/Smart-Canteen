export type MockPaymentOutcome = 'success' | 'failed';

export type PaymentStatus = 'initiated' | 'success' | 'failed';

export interface MockPaymentRequest {
  orderId: number;
  outcome: MockPaymentOutcome;
  failureReason?: string;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  provider: 'mock' | 'razorpay';
  providerPaymentId: string | null;
  amount: string;
  status: PaymentStatus;
  failureReason: string | null;
  paidAt: string | null;
}

export interface MockPaymentOrderResult {
  id: number;
  orderCode: string;
  status: 'pending_payment' | 'paid';
  totalAmount: string;
  paidAt?: string | null;
  reservationExpiresAt?: string | null;
}

export interface MockPaymentResult {
  idempotent: boolean;
  message: string;
  order: MockPaymentOrderResult;
  payment: PaymentRecord;
}

export interface MockPaymentApiResponse {
  status: 'ok' | 'error';
  code?: string;
  idempotent?: boolean;
  message?: string;
  order?: MockPaymentOrderResult;
  payment?: PaymentRecord;
}
