import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createStaffUser, fetchAllUsers } from '../api/authApi';
import type { ManagedUser } from '../types/auth';

export function AdminPanel() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'kitchen' | 'pickup' | 'admin'>('kitchen');
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const created = await createStaffUser({
        fullName: fullName.trim(),
        username: username.trim().toUpperCase(),
        email: email.trim() || undefined,
        password,
        role,
      });
      setSuccess(
        `Created ${created.role} account "${created.collegeId || created.email}".`
      );
      setFullName('');
      setUsername('');
      setEmail('');
      setPassword('');
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to create staff account.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="kitchen-container" aria-label="Admin user management">
      <div className="kitchen-toolbar">
        <div>
          <h2 className="category-title">Admin — Staff &amp; Users</h2>
          <p className="kitchen-meta">
            Create kitchen, pickup, or admin accounts (no public signup)
          </p>
        </div>
        <button
          type="button"
          className="refresh-button"
          disabled={loading}
          onClick={loadUsers}
        >
          Refresh
        </button>
      </div>

      <div className="admin-grid">
        <div className="order-summary">
          <h3 className="summary-title">Create Staff Account</h3>
          <form className="checkout-form" onSubmit={handleCreateStaff}>
            <div className="form-field">
              <label htmlFor="staff-name">Full Name</label>
              <input
                id="staff-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Kitchen Counter 1"
                disabled={submitting}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="staff-username">Username / ID</label>
              <input
                id="staff-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g., KITCHEN01"
                disabled={submitting}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="staff-email">Email (optional)</label>
              <input
                id="staff-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g., kitchen01@jiet.local"
                disabled={submitting}
              />
            </div>

            <div className="form-field">
              <label htmlFor="staff-role">Role</label>
              <select
                id="staff-role"
                className="form-select"
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as 'kitchen' | 'pickup' | 'admin')
                }
                disabled={submitting}
              >
                <option value="kitchen">Kitchen Staff</option>
                <option value="pickup">Pickup Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="staff-password">Password (min 8 chars)</label>
              <input
                id="staff-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Set a strong password"
                disabled={submitting}
                required
              />
            </div>

            {success && (
              <div className="payment-success-banner" role="status">
                {success}
              </div>
            )}

            {error && (
              <div className="inline-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="primary-button summary-checkout-btn"
              disabled={submitting}
            >
              {submitting ? 'Creating...' : 'Create Account'}
            </button>
          </form>
        </div>

        <div className="order-summary">
          <h3 className="summary-title">Existing Accounts ({users.length})</h3>
          {loading ? (
            <p className="tracking-note">Loading users...</p>
          ) : users.length === 0 ? (
            <p className="tracking-note">No users found.</p>
          ) : (
            <div className="admin-users-list">
              {users.map((u) => (
                <div key={u.id} className="admin-user-row">
                  <div>
                    <strong>{u.fullName}</strong>
                    <div className="kitchen-time">
                      {u.collegeId || '—'} · {u.email}
                    </div>
                  </div>
                  <span className={`status-pill role-badge role-${u.role}`}>
                    {u.role}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
