import type { AuthUser } from '../types/auth';
import type { CartItem } from '../types/cart';

interface CartSectionProps {
  cart: CartItem[];
  totalCount: number;
  totalPaise: number;
  submitting: boolean;
  checkoutError: string | null;
  currentUser: AuthUser | null;
  onUpdateQuantity: (menuItemId: number, nextQty: number) => void;
  onRemoveItem: (menuItemId: number) => void;
  onClearCart: () => void;
  onBackToMenu: () => void;
  onCheckout: () => Promise<void>;
  onRequireLogin: () => void;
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
  currentUser,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onBackToMenu,
  onCheckout,
  onRequireLogin,
}: CartSectionProps) {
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

          {currentUser && currentUser.role === 'student' ? (
            <div className="checkout-form">
              <div className="auth-student-info">
                <span className="meta-label">Ordering as</span>
                <strong>{currentUser.fullName}</strong>
                <span className="kitchen-time">{currentUser.collegeId}</span>
              </div>

              {checkoutError && (
                <div className="inline-error" role="alert">
                  {checkoutError}
                </div>
              )}

              <button
                type="button"
                className="primary-button summary-checkout-btn"
                disabled={submitting}
                onClick={onCheckout}
              >
                {submitting ? 'Reserving Order...' : 'Checkout'}
              </button>
              <p className="summary-note">
                Stock will be held for 5 minutes while you complete simulated payment.
              </p>
            </div>
          ) : (
            <div className="checkout-form">
              <p className="summary-note">
                Please sign in with a student account to place your order.
              </p>
              <button
                type="button"
                className="primary-button summary-checkout-btn"
                onClick={onRequireLogin}
              >
                Sign In to Checkout
              </button>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
