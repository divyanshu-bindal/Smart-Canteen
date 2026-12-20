import { useEffect, useRef, useState } from 'react';
import { fetchOrderById } from '../api/orderApi';
import type { CreatedOrder, OrderStatus, TrackedOrder } from '../types/order';

interface OrderConfirmationProps {
  order: CreatedOrder | TrackedOrder;
  onBackToMenu: () => void;
  backLabel?: string;
}

const POLL_INTERVAL_MS = 3000;

const TRACKING_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending_payment', label: 'Pending Payment' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'collected', label: 'Collected' },
];

function getStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'pending_payment':
    case 'paid':
      return 0;
    case 'preparing':
      return 1;
    case 'ready':
      return 2;
    case 'collected':
      return 3;
    default:
      return -1;
  }
}

function getStatusMeta(status: OrderStatus): {
  label: string;
  pillClass: string;
  heading: string;
} {
  switch (status) {
    case 'pending_payment':
      return {
        label: 'Pending Payment',
        pillClass: 'status-pending',
        heading: 'Order Created!',
      };
    case 'paid':
      return {
        label: 'Paid',
        pillClass: 'status-paid',
        heading: 'Order Confirmed!',
      };
    case 'preparing':
      return {
        label: 'Preparing',
        pillClass: 'status-preparing',
        heading: 'Order is Being Prepared',
      };
    case 'ready':
      return {
        label: 'Ready',
        pillClass: 'status-ready',
        heading: 'Ready for Pickup!',
      };
    case 'collected':
      return {
        label: 'Collected',
        pillClass: 'status-collected',
        heading: 'Order Collected',
      };
    case 'expired':
      return {
        label: 'Expired',
        pillClass: 'stock-out',
        heading: 'Order Expired',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        pillClass: 'stock-out',
        heading: 'Order Cancelled',
      };
  }
}

function formatMoney(amount: string): string {
  const numeric = Number(amount);
  return Number.isNaN(numeric) ? `₹${amount}` : `₹${numeric.toFixed(2)}`;
}

function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function OrderConfirmation({
  order,
  onBackToMenu,
  backLabel = 'Back to Menu',
}: OrderConfirmationProps) {
  const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setTrackedOrder(null);
    setLoading(true);
    setError(null);

    async function loadOrder(isInitial = false) {
      if (inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;

      try {
        const latest = await fetchOrderById(order.id, controller.signal);
        if (!active) {
          return;
        }
        setTrackedOrder(latest);
        setError(null);
      } catch (err) {
        if (!active || controller.signal.aborted) {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to refresh order status.'
        );
      } finally {
        inFlightRef.current = false;
        if (active && isInitial) {
          setLoading(false);
        }
      }
    }

    loadOrder(true);

    const intervalId = window.setInterval(() => {
      loadOrder(false);
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      inFlightRef.current = false;
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [order.id]);

  const currentStatus: OrderStatus = trackedOrder?.status ?? order.status;
  const displayItems = trackedOrder?.items ?? order.items;
  const displayTotal = trackedOrder?.totalAmount ?? order.totalAmount;
  const displayOrderCode = trackedOrder?.orderCode ?? order.orderCode;
  const displayExpiry =
    trackedOrder?.reservationExpiresAt ?? order.reservationExpiresAt;
  const displayStudentName = order.studentName;
  const displayCollegeId = trackedOrder?.collegeId ?? order.collegeId;

  const statusMeta = getStatusMeta(currentStatus);
  const stepIndex = getStepIndex(currentStatus);

  return (
    <section className="confirmation-card" aria-label="Order confirmation and tracking">
      <div className="confirmation-header">
        <span className={`status-pill ${statusMeta.pillClass}`}>
          {statusMeta.label}
        </span>
        <h2>{statusMeta.heading}</h2>

        {currentStatus === 'pending_payment' && displayExpiry && (
          <p className="subtitle">
            Your stock is reserved until <strong>{formatTime(displayExpiry)}</strong>.
          </p>
        )}
        {currentStatus === 'preparing' && (
          <p className="subtitle">
            The kitchen is preparing your order right now.
          </p>
        )}
        {currentStatus === 'ready' && (
          <p className="subtitle">
            Show your token number at the pickup counter to collect your order.
          </p>
        )}
        {currentStatus === 'collected' && (
          <p className="subtitle">
            Enjoy your meal!
            {trackedOrder?.collectedAt
              ? ` Collected at ${formatTime(trackedOrder.collectedAt)}.`
              : ''}
          </p>
        )}
      </div>

      {stepIndex >= 0 && (
        <ol className="progress-steps" aria-label="Order status progression">
          {TRACKING_STEPS.map((step, idx) => {
            const isCompleted = idx < stepIndex || currentStatus === 'collected';
            const isActive = idx === stepIndex && currentStatus !== 'collected';

            return (
              <li
                key={step.key}
                className={`progress-step ${isCompleted ? 'step-done' : ''} ${
                  isActive ? 'step-active' : ''
                }`}
                aria-current={isActive ? 'step' : undefined}
              >
                <span className="step-dot">{isCompleted ? '✓' : idx + 1}</span>
                <span className="step-label">{step.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {loading && (
        <p className="tracking-note" role="status">
          Checking latest order status...
        </p>
      )}

      {error && (
        <div className="inline-error" role="alert">
          Could not refresh status: {error}
        </div>
      )}

      <div className="token-box">
        <span className="token-label">Order / Token Number</span>
        <span className="token-code">{displayOrderCode}</span>
      </div>

      <div className="confirmation-meta">
        <div>
          <span className="meta-label">Student</span>
          <strong>{displayStudentName}</strong>
        </div>
        <div>
          <span className="meta-label">College ID</span>
          <strong>{displayCollegeId}</strong>
        </div>
      </div>

      <div className="confirmation-items">
        <h3 className="summary-title">Items Ordered</h3>
        {displayItems.map((item) => (
          <div key={item.menuItemId} className="summary-row">
            <span>
              {item.name} × {item.quantity}
            </span>
            <span>{formatMoney(item.lineTotal)}</span>
          </div>
        ))}
        <div className="summary-divider" />
        <div className="summary-row summary-total">
          <span>Total Amount</span>
          <span>{formatMoney(displayTotal)}</span>
        </div>
      </div>

      <p className="payment-placeholder-note">
        Status refreshes automatically every 3 seconds.
        {currentStatus === 'pending_payment'
          ? ' Payment integration is not enabled yet.'
          : ''}
      </p>

      <button type="button" className="primary-button" onClick={onBackToMenu}>
        {backLabel}
      </button>
    </section>
  );
}
