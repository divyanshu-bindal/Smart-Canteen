export type UserRole = 'student' | 'kitchen' | 'pickup' | 'admin';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  collegeId: string | null;
  role: UserRole;
}

export interface ManagedUser extends AuthUser {
  isActive: boolean;
  createdAt: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface RegisterStudentRequest {
  fullName: string;
  collegeId: string;
  email?: string;
  password: string;
}

export interface CreateStaffRequest {
  fullName: string;
  username: string;
  email?: string;
  password: string;
  role: 'kitchen' | 'pickup' | 'admin';
}

export interface AuthApiResponse {
  status: 'ok' | 'error';
  message?: string;
  token?: string;
  user?: AuthUser;
}

export interface UsersListApiResponse {
  status: 'ok' | 'error';
  count?: number;
  users?: ManagedUser[];
  message?: string;
}
