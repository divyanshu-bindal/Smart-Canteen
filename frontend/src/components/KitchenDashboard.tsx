import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchKitchenOrders, updateOrderStatus } from '../api/orderApi';
import type { KitchenNextStatus, KitchenOrder } from '../types/order';

const POLL_INTERVAL_MS = 3000;

function getStatusMeta(status: KitchenOrder['status']): {
  label: string;
  badgeClass: string;
  cardClass: string;
  actionLabel: string | null;
  nextStatus: KitchenNextStatus | null;
} {
  switch (status) {
    case 'pending_payment':
      return {
        label: 'Pending Payment',
        badgeClass: 'status-pending',
        cardClass: 'kitchen-card-pending',
        actionLabel: null,
        nextStatus: null,
      };
    case 'paid':
      return {
        label: 'Paid',
        badgeClass: 'status-paid',
        cardClass: 'kitchen-card-pending',
        actionLabel: 'Start Preparing',
        nextStatus: 'preparing',
      };
    case 'preparing':
      return {
        label: 'Preparing',
        badgeClass: 'status-preparing',
        cardClass: 'kitchen-card-preparing',
        actionLabel: 'Mark Ready',
        nextStatus: 'ready',
      };
    case 'ready':
      return {
        label: 'Ready',
        badgeClass: 'status-ready',
        cardClass: 'kitchen-card-ready',
        actionLabel: null,
        nextStatus: null,
      };
  }
}

function formatOrderTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function KitchenDashboard() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const inFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const loadOrders = useCallback(async (isInitial = false) => {
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;

    if (isInitial) {
      setLoading(true);
    }

    try {
      const nextOrders = await fetchKitchenOrders();
      if (!mountedRef.current) {
        return;
      }
      // Kitchen receives only paid/preparing/ready orders (unpaid orders cannot be prepared)
      setOrders(nextOrders.filter((order) => order.status !== 'pending_payment'));
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch incoming orders.'
      );
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current && isInitial) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadOrders(true);

    const intervalId = window.setInterval(() => {
      loadOrders(false);
    }, POLL_INTERVAL_MS);

    return () => {
      mountedRef.current = false;
      window.clearInterval(intervalId);
    };
  }, [loadOrders]);

  async function handleTransition(order: KitchenOrder, nextStatus: KitchenNextStatus) {
    setUpdatingOrderId(order.id);
    setError(null);

    try {
      const updated = await updateOrderStatus(order.id, nextStatus);
      setOrders((prev) =>
        prev.map((entry) =>
          entry.id === order.id
            ? {
                ...entry,
                status: nextStatus,
                preparingAt: updated.preparingAt,
                readyAt: updated.readyAt,
              }
            : entry
        )
      );
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not update order status.'
      );
      // Sync with server in case another staff member already updated this order
      await loadOrders(false);
    } finally {
      if (mountedRef.current) {
        setUpdatingOrderId(null);
      }
    }
  }

  const pendingCount = orders.filter(
    (o) => o.status === 'pending_payment' || o.status === 'paid'
  ).length;
  const preparingCount = orders.filter((o) => o.status === 'preparing').length;
  const readyCount = orders.filter((o) => o.status === 'ready').length;

  return (
    <section className="kitchen-container" aria-label="Kitchen dashboard">
      <div className="kitchen-toolbar">
        <div>
          <h2 className="category-title">Kitchen Dashboard</h2>
          <p className="kitchen-meta">
            Auto-refreshes every 3 seconds
            {lastUpdated
              ? ` · Last updated ${lastUpdated.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}`
              : ''}
          </p>
        </div>

        <div className="kitchen-stats">
          <span className="stat-chip stat-pending">Pending: {pendingCount}</span>
          <span className="stat-chip stat-preparing">
            Preparing: {preparingCount}
          </span>
          <span className="stat-chip stat-ready">Ready: {readyCount}</span>
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadOrders(false)}
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="state-box" role="status">
          Loading incoming orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="state-box">
          <p className="state-title">No active orders in the kitchen</p>
          <p className="state-detail">
            New student orders will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="kitchen-grid">
          {orders.map((order) => {
            const meta = getStatusMeta(order.status);
            const isUpdating = updatingOrderId === order.id;

            return (
              <article
                key={order.id}
                className={`kitchen-card ${meta.cardClass}`}
              >
                <div className="kitchen-card-header">
                  <div>
                    <h3 className="kitchen-token">{order.orderCode}</h3>
                    <span className="kitchen-time">
                      Ordered at {formatOrderTime(order.createdAt)}
                    </span>
                  </div>
                  <span className={`status-pill ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </div>

                <ul className="kitchen-items-list">
                  {order.items.map((item) => (
                    <li key={item.id} className="kitchen-item-row">
                      <span className="kitchen-item-qty">{item.quantity}×</span>
                      <span className="kitchen-item-name">{item.name}</span>
                    </li>
                  ))}
                </ul>

                <div className="kitchen-card-footer">
                  {meta.nextStatus && meta.actionLabel ? (
                    <button
                      type="button"
                      className={
                        meta.nextStatus === 'ready'
                          ? 'kitchen-btn-ready'
                          : 'primary-button kitchen-action-btn'
                      }
                      disabled={isUpdating}
                      onClick={() => handleTransition(order, meta.nextStatus!)}
                    >
                      {isUpdating ? 'Updating...' : meta.actionLabel}
                    </button>
                  ) : (
                    <span className="ready-note">
                      Ready for pickup counter
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
