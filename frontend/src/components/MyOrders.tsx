import { useCallback, useEffect, useState } from 'react';
import { fetchMyOrders } from '../api/orderApi';
import type { OrderStatus, TrackedOrder } from '../types/order';

interface MyOrdersProps {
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

export function MyOrders({ onTrackOrder, onBackToMenu }: MyOrdersProps) {
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);

    try {
      const fetchedOrders = await fetchMyOrders(signal);
      if (signal?.aborted) {
        return;
      }
      setOrders(fetchedOrders);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Unable to load your orders.'
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadOrders(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadOrders]);

  return (
    <section className="my-orders-container" aria-label="My Orders">
      <div className="kitchen-toolbar">
        <div>
          <h2 className="category-title">My Orders</h2>
          <p className="kitchen-meta">
            View and track orders placed from your account
          </p>
        </div>

        <button
          type="button"
          className="refresh-button"
          disabled={loading}
          onClick={() => loadOrders()}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="state-box" role="status">
          Loading your orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="state-box">
          <p className="state-title">No orders found</p>
          <p className="state-detail">
            You haven&apos;t placed any orders yet. Browse the menu to get started.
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
