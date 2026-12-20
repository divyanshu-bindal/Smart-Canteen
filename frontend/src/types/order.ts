export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'preparing'
  | 'ready'
  | 'collected'
  | 'expired'
  | 'cancelled';

export type KitchenNextStatus = 'preparing' | 'ready';

export type OrderStatusTransition = KitchenNextStatus | 'collected';

export interface OrderItemPayload {
  menuItemId: number;
  quantity: number;
}

export interface CreateOrderRequest {
  studentName: string;
  collegeId: string;
  items: OrderItemPayload[];
}

export interface CreatedOrderItem {
  menuItemId: number;
  name: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface CreatedOrder {
  id: number;
  orderCode: string;
  status: 'pending_payment';
  studentName: string;
  collegeId: string;
  totalAmount: string;
  reservationExpiresAt: string;
  items: CreatedOrderItem[];
}

export interface CreateOrderApiResponse {
  status: 'ok' | 'error';
  code?: string;
  message?: string;
  order?: CreatedOrder;
}

export interface KitchenOrderItem {
  id: number;
  menuItemId: number;
  name: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface KitchenOrder {
  id: number;
  orderCode: string;
  status: 'pending_payment' | 'paid' | 'preparing' | 'ready';
  totalAmount: string;
  createdAt: string;
  preparingAt: string | null;
  readyAt: string | null;
  items: KitchenOrderItem[];
}

export interface OrdersListApiResponse {
  status: 'ok' | 'error';
  count?: number;
  orders?: KitchenOrder[];
  message?: string;
}

export interface StoredOrderRef {
  id: number;
  orderCode: string;
  collegeId: string;
  studentName: string;
}

export interface TrackedOrder {
  id: number;
  orderCode: string;
  status: OrderStatus;
  studentName: string;
  collegeId: string | null;
  totalAmount: string;
  reservationExpiresAt: string | null;
  createdAt: string;
  paidAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  collectedAt: string | null;
  items: KitchenOrderItem[];
}

export interface TrackedOrderApiResponse {
  status: 'ok' | 'error';
  message?: string;
  order?: TrackedOrder;
}

export interface StudentOrdersApiResponse {
  status: 'ok' | 'error';
  count?: number;
  orders?: TrackedOrder[];
  message?: string;
}

export interface UpdateOrderStatusApiResponse {
  status: 'ok' | 'error';
  code?: string;
  message?: string;
  order?: {
    id: number;
    orderCode: string;
    status: OrderStatus;
    preparingAt: string | null;
    readyAt: string | null;
    collectedAt?: string | null;
  };
}
