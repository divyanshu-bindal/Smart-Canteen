import type { OrderStatus } from './order';

export interface AdminCategory {
  id: number;
  name: string;
  displayOrder: number;
  isActive: boolean;
}

export interface AdminMenuItem {
  id: number;
  categoryId: number;
  category: string;
  categoryActive: boolean;
  name: string;
  description: string | null;
  price: string;
  stockQty: number;
  isAvailable: boolean;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMenuItemRequest {
  categoryId: number;
  name: string;
  description?: string;
  price: number;
  stockQty: number;
  isAvailable: boolean;
  imageUrl?: string;
}

export interface UpdateMenuItemRequest {
  categoryId: number;
  name: string;
  description?: string;
  price: number;
  isAvailable: boolean;
  imageUrl?: string;
}

export interface AdminInventoryItem {
  id: number;
  name: string;
  category: string;
  price: string;
  stockQty: number;
  activeReservedQty: number;
  isAvailable: boolean;
  updatedAt: string;
}

export interface AdminOrderItem {
  id: number;
  menuItemId: number;
  name: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
}

export interface AdminOrder {
  id: number;
  orderCode: string;
  status: OrderStatus;
  totalAmount: string;
  studentName: string;
  collegeId: string | null;
  studentEmail: string;
  reservationExpiresAt: string | null;
  createdAt: string;
  paidAt: string | null;
  preparingAt: string | null;
  readyAt: string | null;
  collectedAt: string | null;
  items: AdminOrderItem[];
}

export interface AdminOrderCounts {
  all: number;
  pending_payment: number;
  paid: number;
  preparing: number;
  ready: number;
  collected: number;
  expired: number;
  cancelled: number;
}
