import { getAuthHeaders } from './authApi';
import type {
  CreateOrderApiResponse,
  CreateOrderRequest,
  CreatedOrder,
  KitchenOrder,
  OrderStatusTransition,
  OrdersListApiResponse,
  StudentOrdersApiResponse,
  TrackedOrder,
  TrackedOrderApiResponse,
  UpdateOrderStatusApiResponse,
} from '../types/order';

const API_BASE_URL = 'http://localhost:5000';

export async function createOrder(payload: CreateOrderRequest): Promise<CreatedOrder> {
  const response = await fetch(`${API_BASE_URL}/api/orders`, {
    method: 'POST',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(payload),
  });

  let data: CreateOrderApiResponse | null = null;
  try {
    data = (await response.json()) as CreateOrderApiResponse;
  } catch {
    // Ignore parse error so we can throw a friendly message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.order) {
    throw new Error(
      data?.message || `Could not place order (HTTP ${response.status}).`
    );
  }

  return data.order;
}

export async function fetchKitchenOrders(
  signal?: AbortSignal
): Promise<KitchenOrder[]> {
  const response = await fetch(`${API_BASE_URL}/api/orders`, {
    headers: getAuthHeaders(),
    signal,
  });

  let data: OrdersListApiResponse | null = null;
  try {
    data = (await response.json()) as OrdersListApiResponse;
  } catch {
    // Ignore parse error so we can throw a friendly message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.orders)) {
    throw new Error(
      data?.message || `Failed to load incoming orders (HTTP ${response.status}).`
    );
  }

  return data.orders;
}

export async function fetchMyOrders(
  signal?: AbortSignal
): Promise<TrackedOrder[]> {
  const response = await fetch(`${API_BASE_URL}/api/orders/my`, {
    headers: getAuthHeaders(),
    signal,
  });

  let data: StudentOrdersApiResponse | null = null;
  try {
    data = (await response.json()) as StudentOrdersApiResponse;
  } catch {
    // Ignore parse error so we can throw a friendly message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.orders)) {
    throw new Error(
      data?.message || `Failed to load your orders (HTTP ${response.status}).`
    );
  }

  return data.orders;
}

export async function fetchStudentOrders(
  collegeId: string,
  signal?: AbortSignal
): Promise<TrackedOrder[]> {
  const encodedId = encodeURIComponent(collegeId.trim().toUpperCase());
  const response = await fetch(`${API_BASE_URL}/api/orders/student/${encodedId}`, {
    headers: getAuthHeaders(),
    signal,
  });

  let data: StudentOrdersApiResponse | null = null;
  try {
    data = (await response.json()) as StudentOrdersApiResponse;
  } catch {
    // Ignore parse error so we can throw a friendly message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.orders)) {
    throw new Error(
      data?.message || `Failed to load your orders (HTTP ${response.status}).`
    );
  }

  return data.orders;
}

export async function fetchOrderById(
  orderId: number,
  signal?: AbortSignal
): Promise<TrackedOrder> {
  const response = await fetch(`${API_BASE_URL}/api/orders/${orderId}`, {
    headers: getAuthHeaders(),
    signal,
  });

  let data: TrackedOrderApiResponse | null = null;
  try {
    data = (await response.json()) as TrackedOrderApiResponse;
  } catch {
    // Ignore parse error so we can throw a friendly message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.order) {
    throw new Error(
      data?.message || `Failed to load order status (HTTP ${response.status}).`
    );
  }

  return data.order;
}

export async function updateOrderStatus(
  orderId: number,
  status: OrderStatusTransition
): Promise<NonNullable<UpdateOrderStatusApiResponse['order']>> {
  const response = await fetch(`${API_BASE_URL}/api/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify({ status }),
  });

  let data: UpdateOrderStatusApiResponse | null = null;
  try {
    data = (await response.json()) as UpdateOrderStatusApiResponse;
  } catch {
    // Ignore parse error so we can throw a friendly message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.order) {
    throw new Error(
      data?.message || `Failed to update order status (HTTP ${response.status}).`
    );
  }

  return data.order;
}
