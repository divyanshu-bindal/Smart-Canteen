import type { MenuApiResponse, MenuItem } from '../types/menu';

const API_BASE_URL = 'http://localhost:5000';

export async function fetchMenuItems(signal?: AbortSignal): Promise<MenuItem[]> {
  const response = await fetch(`${API_BASE_URL}/api/menu`, { signal });

  let data: MenuApiResponse | null = null;
  try {
    data = (await response.json()) as MenuApiResponse;
  } catch {
    // Ignore JSON parse error so we can throw a clear message below
  }

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.items)) {
    throw new Error(data?.message || `Failed to load menu (HTTP ${response.status})`);
  }

  return data.items;
}
