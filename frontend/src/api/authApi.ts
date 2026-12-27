import type {
  AuthApiResponse,
  AuthUser,
  CreateStaffRequest,
  LoginRequest,
  ManagedUser,
  RegisterStudentRequest,
  UsersListApiResponse,
} from '../types/auth';

const API_BASE_URL = 'http://localhost:5000';
const TOKEN_STORAGE_KEY = 'jiet_canteen_auth_token';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g., private browsing)
  }
}

export function getAuthHeaders(extraHeaders: Record<string, string> = {}): Record<string, string> {
  const token = getStoredToken();
  if (!token) {
    return extraHeaders;
  }
  return {
    ...extraHeaders,
    Authorization: `Bearer ${token}`,
  };
}

export async function loginUser(
  payload: LoginRequest
): Promise<{ token: string; user: AuthUser }> {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data: AuthApiResponse | null = null;
  try {
    data = (await response.json()) as AuthApiResponse;
  } catch {
    // Ignore parse error
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.token || !data.user) {
    throw new Error(data?.message || `Login failed (HTTP ${response.status}).`);
  }

  return { token: data.token, user: data.user };
}

export async function registerStudent(
  payload: RegisterStudentRequest
): Promise<{ token: string; user: AuthUser }> {
  const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data: AuthApiResponse | null = null;
  try {
    data = (await response.json()) as AuthApiResponse;
  } catch {
    // Ignore parse error
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.token || !data.user) {
    throw new Error(
      data?.message || `Registration failed (HTTP ${response.status}).`
    );
  }

  return { token: data.token, user: data.user };
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    headers: getAuthHeaders(),
  });

  let data: AuthApiResponse | null = null;
  try {
    data = (await response.json()) as AuthApiResponse;
  } catch {
    // Ignore parse error
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.user) {
    throw new Error(data?.message || 'Session expired. Please log in again.');
  }

  return data.user;
}

export async function createStaffUser(
  payload: CreateStaffRequest
): Promise<AuthUser> {
  const response = await fetch(`${API_BASE_URL}/api/auth/staff`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });

  let data: AuthApiResponse | null = null;
  try {
    data = (await response.json()) as AuthApiResponse;
  } catch {
    // Ignore parse error
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.user) {
    throw new Error(
      data?.message || `Failed to create staff account (HTTP ${response.status}).`
    );
  }

  return data.user;
}

export async function fetchAllUsers(): Promise<ManagedUser[]> {
  const response = await fetch(`${API_BASE_URL}/api/auth/users`, {
    headers: getAuthHeaders(),
  });

  let data: UsersListApiResponse | null = null;
  try {
    data = (await response.json()) as UsersListApiResponse;
  } catch {
    // Ignore parse error
  }

  if (!response.ok || !data || data.status !== 'ok' || !Array.isArray(data.users)) {
    throw new Error(
      data?.message || `Failed to load users (HTTP ${response.status}).`
    );
  }

  return data.users;
}

export async function updateUserActiveStatus(
  userId: number,
  isActive: boolean
): Promise<ManagedUser> {
  const response = await fetch(`${API_BASE_URL}/api/auth/users/${userId}/status`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ isActive }),
  });

  let data: { status: 'ok' | 'error'; user?: ManagedUser; message?: string } | null =
    null;
  try {
    data = (await response.json()) as {
      status: 'ok' | 'error';
      user?: ManagedUser;
      message?: string;
    };
  } catch {
    // Ignore parse error
  }

  if (!response.ok || !data || data.status !== 'ok' || !data.user) {
    throw new Error(
      data?.message || `Failed to update user status (HTTP ${response.status}).`
    );
  }

  return data.user;
}
