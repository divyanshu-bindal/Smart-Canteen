import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchStudentOrders } from '../api/orderApi';
import type { OrderStatus, StoredOrderRef, TrackedOrder } from '../types/order';

interface MyOrdersProps {
  savedCollegeId: string;
  savedOrderRefs: StoredOrderRef[];
  onCollegeIdChange: (collegeId: string) => void;
  onTrackOrder: (order: TrackedOrder) => void;
  onBackToMenu: () => void;
}

function getStatusBadge(status: OrderStatus): { label: string; className: string } {
  switch (status) {
    case 'pending_payment':
      return { label: 'Pending Payment', className: 'status-pending' };
    case 'paid':
      return { label: 'Paid', className: 'status-paid' };
    case 'preparing':
      return { label: 'Preparing', className: 'status-preparing' };
    case 'ready':
      return { label: 'Ready', className: 'status-ready' };
    case 'collected':
      return { label: 'Collected', className: 'status-collected' };
    case 'expired':
      return { label: 'Expired', className: 'stock-out' };
    case 'cancelled':
      return { label: 'Cancelled', className: 'stock-out' };
  }
}

function formatMoney(amount: string): string {
  const numeric = Number(amount);
  return Number.isNaN(numeric) ? `₹${amount}` : `₹${numeric.toFixed(2)}`;
}

function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return date.toLocaleString([], {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MyOrders({
  savedCollegeId,
  savedOrderRefs,
  onCollegeIdChange,
  onTrackOrder,
  onBackToMenu,
}: MyOrdersProps) {
  const [collegeIdInput, setCollegeIdInput] = useState<string>(savedCollegeId);
  const [activeCollegeId, setActiveCollegeId] = useState<string>(savedCollegeId);
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(savedCollegeId));
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (savedCollegeId && !activeCollegeId) {
      setCollegeIdInput(savedCollegeId);
      setActiveCollegeId(savedCollegeId);
    }
  }, [savedCollegeId, activeCollegeId]);

  const loadOrders = useCallback(async (collegeId: string, signal?: AbortSignal) => {
    const normalized = collegeId.trim().toUpperCase();
    if (!normalized) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const fetchedOrders = await fetchStudentOrders(normalized, signal);
      if (signal?.aborted) {
        return;
      }
      setOrders(fetchedOrders);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load your orders.'
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeCollegeId) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    loadOrders(activeCollegeId, controller.signal);

    return () => {
      controller.abort();
    };
  }, [activeCollegeId, loadOrders]);

  function handleLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = collegeIdInput.trim().toUpperCase();

    if (!/^[A-Za-z0-9-]{3,30}$/.test(trimmed)) {
      setFormError(
        'Please enter a valid college ID (3-30 letters, numbers, or hyphens).'
      );
      return;
    }

    setFormError(null);
    setActiveCollegeId(trimmed);
    onCollegeIdChange(trimmed);
  }

  return (
    <section className="my-orders-container" aria-label="My Orders">
      <div className="kitchen-toolbar">
        <div>
          <h2 className="category-title">My Orders</h2>
          <p className="kitchen-meta">
            View and track orders placed with your college ID
          </p>
        </div>

        {activeCollegeId && (
          <button
            type="button"
            className="refresh-button"
            disabled={loading}
            onClick={() => loadOrders(activeCollegeId)}
          >
            Refresh
          </button>
        )}
      </div>

      <form className="order-lookup-form" onSubmit={handleLookupSubmit} noValidate>
        <input
          type="text"
          className="pickup-search-input"
          aria-label="College ID"
          placeholder="Enter your College ID (e.g., 24EJICS001)"
          value={collegeIdInput}
          onChange={(e) => setCollegeIdInput(e.target.value)}
          maxLength={30}
        />
        <button type="submit" className="primary-button" disabled={loading}>
          Load Orders
        </button>
      </form>

      {formError && (
        <div className="inline-error" role="alert">
          {formError}
        </div>
      )}

      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}

      {!activeCollegeId ? (
        <div className="state-box">
          <p className="state-title">No college ID saved yet</p>
          <p className="state-detail">
            Place an order from the menu or enter your college ID above to view your orders.
          </p>
          <button type="button" className="primary-button" onClick={onBackToMenu}>
            Browse Menu
          </button>
        </div>
      ) : loading ? (
        <div className="state-box" role="status">
          Loading your orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="state-box">
          <p className="state-title">No orders found</p>
          <p className="state-detail">
            No orders were found for college ID <strong>{activeCollegeId}</strong>.
            {savedOrderRefs.length > 0 &&
              ` Recent saved tokens: ${savedOrderRefs.map((r) => r.orderCode).join(', ')}.`}
          </p>
          <button type="button" className="primary-button" onClick={onBackToMenu}>
            Browse Menu
          </button>
        </div>
      ) : (
        <div className="my-orders-list">
          {orders.map((order) => {
            const badge = getStatusBadge(order.status);

            return (
              <article key={order.id} className="my-order-card">
                <div className="kitchen-card-header">
                  <div>
                    <h3 className="kitchen-token">{order.orderCode}</h3>
                    <span className="kitchen-time">
                      Placed {formatDateTime(order.createdAt)}
                    </span>
                  </div>
                  <span className={`status-pill ${badge.className}`}>
                    {badge.label}
                  </span>
                </div>

                <ul className="kitchen-items-list">
                  {order.items.map((item) => (
                    <li key={item.id} className="my-order-item-row">
                      <span>
                        <strong>{item.quantity}×</strong> {item.name}
                      </span>
                      <span>{formatMoney(item.lineTotal)}</span>
                    </li>
                  ))}
                </ul>

                <div className="my-order-footer">
                  <span className="my-order-total">
                    Total: {formatMoney(order.totalAmount)}
                  </span>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => onTrackOrder(order)}
                  >
                    Track Order
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
