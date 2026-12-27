import { getAuthHeaders } from './authApi';
import type {
  AdminCategory,
  AdminInventoryItem,
  AdminMenuItem,
  AdminOrder,
  AdminOrderCounts,
  CreateMenuItemRequest,
  UpdateMenuItemRequest,
} from '../types/admin';
import type { OrderStatus } from '../types/order';

const API_BASE_URL = 'http://localhost:5000';

async function parseJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchAdminCategories(): Promise<AdminCategory[]> {
  const response = await fetch(`${API_BASE_URL}/api/admin/categories`, {
    headers: getAuthHeaders(),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    categories?: AdminCategory[];
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.categories)) {
    throw new Error(data?.message || `Failed to load categories (HTTP ${response.status}).`);
  }
  return data.categories;
}

export async function fetchAdminMenuItems(): Promise<AdminMenuItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/admin/menu`, {
    headers: getAuthHeaders(),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    items?: AdminMenuItem[];
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.items)) {
    throw new Error(data?.message || `Failed to load menu items (HTTP ${response.status}).`);
  }
  return data.items;
}

export async function createMenuItem(
  payload: CreateMenuItemRequest
): Promise<AdminMenuItem> {
  const response = await fetch(`${API_BASE_URL}/api/admin/menu`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    item?: AdminMenuItem;
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !data.item) {
    throw new Error(data?.message || `Failed to create menu item (HTTP ${response.status}).`);
  }
  return data.item;
}

export async function updateMenuItem(
  itemId: number,
  payload: UpdateMenuItemRequest
): Promise<AdminMenuItem> {
  const response = await fetch(`${API_BASE_URL}/api/admin/menu/${itemId}`, {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    item?: AdminMenuItem;
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !data.item) {
    throw new Error(data?.message || `Failed to update menu item (HTTP ${response.status}).`);
  }
  return data.item;
}

export async function toggleMenuItemAvailability(
  itemId: number,
  isAvailable: boolean
): Promise<{ id: number; isAvailable: boolean }> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/menu/${itemId}/availability`,
    {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ isAvailable }),
    }
  );
  const data = await parseJson<{
    status: 'ok' | 'error';
    item?: { id: number; isAvailable: boolean };
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !data.item) {
    throw new Error(
      data?.message || `Failed to update availability (HTTP ${response.status}).`
    );
  }
  return data.item;
}

export async function deleteMenuItem(itemId: number): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/admin/menu/${itemId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok') {
    throw new Error(data?.message || `Failed to delete menu item (HTTP ${response.status}).`);
  }
  return data.message || 'Menu item deleted.';
}

export async function fetchAdminInventory(): Promise<AdminInventoryItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/admin/inventory`, {
    headers: getAuthHeaders(),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    items?: AdminInventoryItem[];
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.items)) {
    throw new Error(data?.message || `Failed to load inventory (HTTP ${response.status}).`);
  }
  return data.items;
}

export async function adjustInventoryStock(
  itemId: number,
  payload: { mode: 'increment'; delta: number } | { mode: 'set'; stockQty: number }
): Promise<{ id: number; name: string; stockQty: number; isAvailable: boolean }> {
  const response = await fetch(
    `${API_BASE_URL}/api/admin/inventory/${itemId}/stock`,
    {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  const data = await parseJson<{
    status: 'ok' | 'error';
    item?: { id: number; name: string; stockQty: number; isAvailable: boolean };
    message?: string;
  }>(response);

  if (!response.ok || !data || data.status !== 'ok' || !data.item) {
    throw new Error(data?.message || `Failed to update stock (HTTP ${response.status}).`);
  }
  return data.item;
}

export async function fetchAdminOrders(
  status: 'all' | OrderStatus = 'all',
  search = ''
): Promise<{ orders: AdminOrder[]; counts: AdminOrderCounts }> {
  const params = new URLSearchParams();
  if (status && status !== 'all') {
    params.set('status', status);
  }
  if (search.trim()) {
    params.set('search', search.trim());
  }
  const queryString = params.toString();
  const url = `${API_BASE_URL}/api/admin/orders${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    headers: getAuthHeaders(),
  });
  const data = await parseJson<{
    status: 'ok' | 'error';
    orders?: AdminOrder[];
    counts?: AdminOrderCounts;
    message?: string;
  }>(response);

  if (
    !response.ok ||
    !data ||
    data.status !== 'ok' ||
    !Array.isArray(data.orders) ||
    !data.counts
  ) {
    throw new Error(data?.message || `Failed to load orders (HTTP ${response.status}).`);
  }
  return { orders: data.orders, counts: data.counts };
}
