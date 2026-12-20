import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchKitchenOrders, updateOrderStatus } from '../api/orderApi';
import type { KitchenOrder } from '../types/order';

const POLL_INTERVAL_MS = 3000;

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

export function PickupDashboard() {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [collectingOrderId, setCollectingOrderId] = useState<number | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const inFlightRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const loadReadyOrders = useCallback(async (isInitial = false) => {
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;

    if (isInitial) {
      setLoading(true);
    }

    try {
      const allActiveOrders = await fetchKitchenOrders();
      if (!mountedRef.current) {
        return;
      }
      const readyOrders = allActiveOrders.filter((order) => order.status === 'ready');
      setOrders(readyOrders);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch ready orders.'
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
    loadReadyOrders(true);

    const intervalId = window.setInterval(() => {
      loadReadyOrders(false);
    }, POLL_INTERVAL_MS);

    return () => {
      mountedRef.current = false;
      window.clearInterval(intervalId);
    };
  }, [loadReadyOrders]);

  async function handleMarkCollected(order: KitchenOrder) {
    setCollectingOrderId(order.id);
    setError(null);

    try {
      await updateOrderStatus(order.id, 'collected');
      setOrders((prev) => prev.filter((entry) => entry.id !== order.id));
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not mark order as collected.'
      );
      await loadReadyOrders(false);
    } finally {
      if (mountedRef.current) {
        setCollectingOrderId(null);
      }
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleOrders = normalizedQuery
    ? orders.filter((order) =>
        order.orderCode.toLowerCase().includes(normalizedQuery)
      )
    : orders;

  return (
    <section className="kitchen-container" aria-label="Pickup counter dashboard">
      <div className="kitchen-toolbar">
        <div>
          <h2 className="category-title">Pickup Counter</h2>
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
          <span className="stat-chip stat-ready">Ready: {orders.length}</span>
          <button
            type="button"
            className="refresh-button"
            onClick={() => loadReadyOrders(false)}
          >
            Refresh
          </button>
        </div>
      </div>

      <div className="pickup-search-bar">
        <input
          type="search"
          className="pickup-search-input"
          aria-label="Search by token number"
          placeholder="Search by token number (e.g., JIET-1001)"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="state-box" role="status">
          Loading ready orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="state-box">
          <p className="state-title">No orders ready for pickup</p>
          <p className="state-detail">
            Orders marked Ready by the kitchen will appear here automatically.
          </p>
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="state-box">
          <p className="state-title">No matching orders found</p>
          <p className="state-detail">
            No ready order matches token &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="kitchen-grid">
          {visibleOrders.map((order) => {
            const isCollecting = collectingOrderId === order.id;

            return (
              <article
                key={order.id}
                className="kitchen-card kitchen-card-ready"
              >
                <div className="kitchen-card-header">
                  <div>
                    <h3 className="kitchen-token">{order.orderCode}</h3>
                    <span className="kitchen-time">
                      Ordered at {formatOrderTime(order.createdAt)}
                    </span>
                  </div>
                  <span className="status-pill status-ready">Ready</span>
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
                  <button
                    type="button"
                    className="pickup-btn-collected"
                    disabled={isCollecting}
                    onClick={() => handleMarkCollected(order)}
                  >
                    {isCollecting ? 'Updating...' : 'Mark Collected'}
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
