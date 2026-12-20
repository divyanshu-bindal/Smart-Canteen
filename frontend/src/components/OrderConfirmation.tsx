import { useEffect, useRef, useState } from 'react';
import { fetchOrderById } from '../api/orderApi';
import { PaymentApiError, processMockPayment } from '../api/paymentApi';
import type { CreatedOrder, OrderStatus, TrackedOrder } from '../types/order';
import type { MockPaymentOutcome } from '../types/payment';

interface OrderConfirmationProps {
  order: CreatedOrder | TrackedOrder;
  onBackToMenu: () => void;
  backLabel?: string;
}

const POLL_INTERVAL_MS = 3000;

const TRACKING_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'paid', label: 'Paid' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'collected', label: 'Collected' },
];

function getStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'pending_payment':
      return -1;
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
        heading: 'Complete Payment',
      };
    case 'paid':
      return {
        label: 'Paid',
        pillClass: 'status-paid',
        heading: 'Payment Confirmed!',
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

  const [showPaymentChoices, setShowPaymentChoices] = useState<boolean>(false);
  const [paying, setPaying] = useState<boolean>(false);
  const [isExpiredByTime, setIsExpiredByTime] = useState<boolean>(false);
  const [paymentMessage, setPaymentMessage] = useState<{
    kind: 'success' | 'failed' | 'expired';
    text: string;
    paymentId?: string | null;
  } | null>(null);

  const inFlightRef = useRef<boolean>(false);
  const paymentInFlightRef = useRef<boolean>(false);
  const trackingSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setTrackedOrder(null);
    setLoading(true);
    setError(null);
    setShowPaymentChoices(false);
    setPaying(false);
    setIsExpiredByTime(false);
    setPaymentMessage(null);
    paymentInFlightRef.current = false;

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
        setIsExpiredByTime(
          latest.status === 'pending_payment' &&
            Boolean(latest.reservationExpiresAt) &&
            new Date(latest.reservationExpiresAt!).getTime() <= Date.now()
        );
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

  async function refreshOrderNow() {
    try {
      const latest = await fetchOrderById(order.id);
      setTrackedOrder(latest);
      setIsExpiredByTime(
        latest.status === 'pending_payment' &&
          Boolean(latest.reservationExpiresAt) &&
          new Date(latest.reservationExpiresAt!).getTime() <= Date.now()
      );
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to refresh order status.'
      );
    }
  }

  async function handleSimulatedPayment(outcome: MockPaymentOutcome) {
    if (paymentInFlightRef.current) {
      return;
    }
    paymentInFlightRef.current = true;
    setPaying(true);
    setPaymentMessage(null);

    try {
      const result = await processMockPayment({
        orderId: order.id,
        outcome,
        ...(outcome === 'failed'
          ? { failureReason: 'Simulated payment failure by user' }
          : {}),
      });

      if (result.payment.status === 'success' && result.order.status === 'paid') {
        setShowPaymentChoices(false);
        setPaymentMessage({
          kind: 'success',
          text: result.idempotent
            ? 'Payment was already confirmed for this order.'
            : 'Payment confirmed! Your order has been sent to the kitchen.',
          paymentId: result.payment.providerPaymentId,
        });
        await refreshOrderNow();
        trackingSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      } else if (result.payment.status === 'failed') {
        setPaymentMessage({
          kind: 'failed',
          text:
            result.payment.failureReason ||
            'Payment failed. Your stock is still reserved until expiry — you can retry.',
        });
        await refreshOrderNow();
      }
    } catch (err) {
      if (
        err instanceof PaymentApiError &&
        (err.code === 'RESERVATION_EXPIRED' || err.code === 'INVALID_ORDER_STATUS')
      ) {
        setShowPaymentChoices(false);
        setPaymentMessage({
          kind: 'expired',
          text:
            err.code === 'RESERVATION_EXPIRED'
              ? 'Your 5-minute reservation has expired and the order cannot be paid. Please place a new order.'
              : err.message,
        });
        await refreshOrderNow();
      } else {
        setPaymentMessage({
          kind: 'failed',
          text:
            err instanceof Error
              ? err.message
              : 'Could not process simulated payment. Please try again.',
        });
      }
    } finally {
      paymentInFlightRef.current = false;
      setPaying(false);
    }
  }

  const currentStatus: OrderStatus = trackedOrder?.status ?? order.status;
  const displayItems = trackedOrder?.items ?? order.items;
  const displayTotal = trackedOrder?.totalAmount ?? order.totalAmount;
  const displayOrderCode = trackedOrder?.orderCode ?? order.orderCode;
  const displayExpiry =
    trackedOrder?.reservationExpiresAt ?? order.reservationExpiresAt;
  const displayStudentName = order.studentName;
  const displayCollegeId = trackedOrder?.collegeId ?? order.collegeId;

  const canPay =
    currentStatus === 'pending_payment' &&
    !isExpiredByTime &&
    paymentMessage?.kind !== 'expired';

  const statusMeta = getStatusMeta(currentStatus);
  const stepIndex = getStepIndex(currentStatus);

  return (
    <section
      className="confirmation-card"
      aria-label="Order confirmation and tracking"
    >
      <div className="confirmation-header" ref={trackingSectionRef}>
        <span className={`status-pill ${statusMeta.pillClass}`}>
          {statusMeta.label}
        </span>
        <h2>{statusMeta.heading}</h2>

        {currentStatus === 'pending_payment' && displayExpiry && !isExpiredByTime && (
          <p className="subtitle">
            Your stock is reserved until <strong>{formatTime(displayExpiry)}</strong>.
          </p>
        )}
        {currentStatus === 'paid' && (
          <p className="subtitle">
            Payment verified. Waiting for the kitchen to start preparing your order.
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
        {(currentStatus === 'expired' || isExpiredByTime) && (
          <p className="subtitle">
            Your 5-minute stock reservation has expired. Reserved items are returned to the menu.
          </p>
        )}
      </div>

      {paymentMessage && paymentMessage.kind === 'success' && (
        <div className="payment-success-banner" role="status">
          <strong>{paymentMessage.text}</strong>
          {paymentMessage.paymentId && (
            <span className="payment-ref">Ref: {paymentMessage.paymentId}</span>
          )}
        </div>
      )}

      {paymentMessage && paymentMessage.kind === 'failed' && (
        <div className="inline-error" role="alert">
          <strong>Payment Failed:</strong> {paymentMessage.text}
        </div>
      )}

      {(paymentMessage?.kind === 'expired' ||
        currentStatus === 'expired' ||
        isExpiredByTime) && (
        <div className="payment-warning-banner" role="alert">
          {paymentMessage?.kind === 'expired'
            ? paymentMessage.text
            : 'Reservation expired. This order can no longer be paid — please place a new order from the menu.'}
        </div>
      )}

      {canPay && (
        <div className="payment-box" aria-label="Simulated payment">
          <div className="payment-box-header">
            <strong>Simulated Payment (Demo Mode)</strong>
            <span className="payment-amount">{formatMoney(displayTotal)}</span>
          </div>
          <p className="payment-box-note">
            No real money is charged. Choose a simulated payment result to test the order flow.
          </p>

          {!showPaymentChoices ? (
            <button
              type="button"
              className="primary-button summary-checkout-btn"
              disabled={paying}
              onClick={() => setShowPaymentChoices(true)}
            >
              {paymentMessage?.kind === 'failed' ? 'Retry Payment' : 'Pay Now'}
            </button>
          ) : (
            <div className="payment-actions">
              <button
                type="button"
                className="btn-success"
                disabled={paying}
                onClick={() => handleSimulatedPayment('success')}
              >
                {paying ? 'Processing...' : 'Simulate Success'}
              </button>
              <button
                type="button"
                className="btn-danger-outline"
                disabled={paying}
                onClick={() => handleSimulatedPayment('failed')}
              >
                {paying ? 'Processing...' : 'Simulate Failure'}
              </button>
            </div>
          )}
        </div>
      )}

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
      </p>

      <button type="button" className="primary-button" onClick={onBackToMenu}>
        {backLabel}
      </button>
    </section>
  );
}
