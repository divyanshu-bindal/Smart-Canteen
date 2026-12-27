import { getAuthHeaders } from './authApi';
import type {
  MockPaymentApiResponse,
  MockPaymentRequest,
  MockPaymentResult,
} from '../types/payment';

const API_BASE_URL = 'http://localhost:5000';

export class PaymentApiError extends Error {
  code?: string;
  httpStatus: number;

  constructor(message: string, httpStatus: number, code?: string) {
    super(message);
    this.name = 'PaymentApiError';
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export async function processMockPayment(
  payload: MockPaymentRequest
): Promise<MockPaymentResult> {
  const response = await fetch(`${API_BASE_URL}/api/payments/mock`, {
    method: 'POST',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(payload),
  });

  let data: MockPaymentApiResponse | null = null;
  try {
    data = (await response.json()) as MockPaymentApiResponse;
  } catch {
    // Ignore JSON parse error so we can throw a friendly message below
  }

  if (
    !response.ok ||
    !data ||
    data.status !== 'ok' ||
    !data.order ||
    !data.payment
  ) {
    throw new PaymentApiError(
      data?.message || `Payment request failed (HTTP ${response.status}).`,
      response.status,
      data?.code
    );
  }

  return {
    idempotent: Boolean(data.idempotent),
    message: data.message || 'Payment processed.',
    order: data.order,
    payment: data.payment,
  };
}
