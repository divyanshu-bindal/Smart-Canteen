export interface MenuItem {
  id: number;
  name: string;
  description: string | null;
  // Returned as a decimal string (e.g., "15.00") by mysql2 to preserve precision
  price: string;
  stock_qty: number;
  category: string;
  image_url: string | null;
}

export interface MenuApiResponse {
  status: 'ok' | 'error';
  count?: number;
  items?: MenuItem[];
  message?: string;
}
