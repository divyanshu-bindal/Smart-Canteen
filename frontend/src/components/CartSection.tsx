import { useState, type FormEvent } from 'react';
import type { CartItem } from '../types/cart';

interface CartSectionProps {
  cart: CartItem[];
  totalCount: number;
  totalPaise: number;
  submitting: boolean;
  checkoutError: string | null;
  onUpdateQuantity: (menuItemId: number, nextQty: number) => void;
  onRemoveItem: (menuItemId: number) => void;
  onClearCart: () => void;
  onBackToMenu: () => void;
  onCheckout: (studentName: string, collegeId: string) => Promise<void>;
}

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

function toPaise(price: string): number {
  const numeric = Number(price);
  return Number.isNaN(numeric) ? 0 : Math.round(numeric * 100);
}

export function CartSection({
  cart,
  totalCount,
  totalPaise,
  submitting,
  checkoutError,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onBackToMenu,
  onCheckout,
}: CartSectionProps) {
  const [studentName, setStudentName] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = studentName.trim();
    const trimmedId = collegeId.trim().toUpperCase();

    if (trimmedName.length < 2) {
      setFormError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (!/^[A-Za-z0-9-]{3,30}$/.test(trimmedId)) {
      setFormError(
        'Please enter a valid college ID (3-30 letters, numbers, or hyphens).'
      );
      return;
    }

    setFormError(null);
    await onCheckout(trimmedName, trimmedId);
  }

  if (cart.length === 0) {
    return (
      <section className="cart-container" aria-label="Shopping cart">
        <div className="state-box">
          <p className="state-title">Your cart is empty</p>
          <p className="state-detail">Add items from the menu to get started.</p>
          <button type="button" className="primary-button" onClick={onBackToMenu}>
            Browse Menu
          </button>
        </div>
      </section>
    );
  }

  const displayedError = formError || checkoutError;

  return (
    <section className="cart-container" aria-label="Shopping cart">
      <div className="cart-header">
        <h2 className="category-title">Your Cart ({totalCount})</h2>
        <button
          type="button"
          className="text-button"
          disabled={submitting}
          onClick={onClearCart}
        >
          Clear Cart
        </button>
      </div>

      <div className="cart-layout">
        <div className="cart-items">
          {cart.map(({ item, quantity }) => {
            const unitPaise = toPaise(item.price);
            const linePaise = unitPaise * quantity;
            const atMaxStock = quantity >= item.stock_qty;

            return (
              <article key={item.id} className="cart-item-card">
                <div className="cart-item-info">
                  <h3 className="item-name">{item.name}</h3>
                  <p className="cart-item-meta">
                    {formatPaise(unitPaise)} each · {item.stock_qty} available
                  </p>
                  {atMaxStock && (
                    <p className="stock-limit-note">Maximum available stock added</p>
                  )}
                </div>

                <div className="cart-item-actions">
                  <div className="qty-controls" aria-label={`Quantity for ${item.name}`}>
                    <button
                      type="button"
                      className="qty-button"
                      disabled={submitting}
                      aria-label={`Decrease quantity of ${item.name}`}
                      onClick={() => onUpdateQuantity(item.id, quantity - 1)}
                    >
                      −
                    </button>
                    <span className="qty-value">{quantity}</span>
                    <button
                      type="button"
                      className="qty-button"
                      aria-label={`Increase quantity of ${item.name}`}
                      disabled={submitting || atMaxStock}
                      onClick={() => onUpdateQuantity(item.id, quantity + 1)}
                    >
                      +
                    </button>
                  </div>

                  <span className="cart-line-total">{formatPaise(linePaise)}</span>

                  <button
                    type="button"
                    className="remove-button"
                    disabled={submitting}
                    onClick={() => onRemoveItem(item.id)}
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <aside className="order-summary" aria-label="Order summary">
          <h3 className="summary-title">Order Summary</h3>
          <div className="summary-row">
            <span>Items ({totalCount})</span>
            <span>{formatPaise(totalPaise)}</span>
          </div>
          <div className="summary-divider" />
          <div className="summary-row summary-total">
            <span>Total</span>
            <span>{formatPaise(totalPaise)}</span>
          </div>

          <form className="checkout-form" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="student-name">Student Name</label>
              <input
                id="student-name"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g., Rahul Sharma"
                maxLength={100}
                disabled={submitting}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="college-id">College ID / Roll No.</label>
              <input
                id="college-id"
                type="text"
                value={collegeId}
                onChange={(e) => setCollegeId(e.target.value)}
                placeholder="e.g., 24EJICS001"
                maxLength={30}
                disabled={submitting}
                required
              />
            </div>

            {displayedError && (
              <div className="inline-error" role="alert">
                {displayedError}
              </div>
            )}

            <button
              type="submit"
              className="primary-button summary-checkout-btn"
              disabled={submitting}
            >
              {submitting ? 'Reserving Order...' : 'Checkout'}
            </button>
            <p className="summary-note">
              Stock will be held for 5 minutes. Payment is not enabled yet.
            </p>
          </form>
        </aside>
      </div>
    </section>
  );
}
