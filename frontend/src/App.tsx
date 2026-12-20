import { useEffect, useState } from 'react';
import { fetchMenuItems } from './api/menuApi';
import { createOrder } from './api/orderApi';
import { CartSection } from './components/CartSection';
import { KitchenDashboard } from './components/KitchenDashboard';
import { MyOrders } from './components/MyOrders';
import { OrderConfirmation } from './components/OrderConfirmation';
import { PickupDashboard } from './components/PickupDashboard';
import type { CartItem } from './types/cart';
import type { MenuItem } from './types/menu';
import type { CreatedOrder, StoredOrderRef, TrackedOrder } from './types/order';
import './App.css';

const COLLEGE_ID_STORAGE_KEY = 'jiet_canteen_college_id';
const SAVED_ORDERS_STORAGE_KEY = 'jiet_canteen_orders';

function readSavedCollegeId(): string {
  try {
    return window.localStorage.getItem(COLLEGE_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function readSavedOrders(): StoredOrderRef[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ORDERS_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredOrderRef[]) : [];
  } catch {
    return [];
  }
}

interface CategoryGroup {
  name: string;
  items: MenuItem[];
}

function groupByCategory(items: MenuItem[]): CategoryGroup[] {
  const groups = new Map<string, MenuItem[]>();

  for (const item of items) {
    const existing = groups.get(item.category);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(item.category, [item]);
    }
  }

  return Array.from(groups, ([name, categoryItems]) => ({
    name,
    items: categoryItems,
  }));
}

function toPaise(price: string): number {
  const numericPrice = Number(price);
  return Number.isNaN(numericPrice) ? 0 : Math.round(numericPrice * 100);
}

function formatPrice(price: string): string {
  const numericPrice = Number(price);
  if (Number.isNaN(numericPrice)) {
    return `₹${price}`;
  }
  return `₹${numericPrice.toFixed(2)}`;
}

function formatPaise(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

function getStockStatus(stockQty: number): { label: string; className: string } {
  if (stockQty <= 0) {
    return { label: 'Out of stock', className: 'stock-out' };
  }
  if (stockQty <= 10) {
    return { label: `Only ${stockQty} left`, className: 'stock-low' };
  }
  return { label: `${stockQty} in stock`, className: 'stock-ok' };
}

function App() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const [activeView, setActiveView] = useState<'student' | 'kitchen' | 'pickup'>('student');
  const [studentSection, setStudentSection] = useState<'menu' | 'my-orders'>('menu');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState<boolean>(false);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<CreatedOrder | TrackedOrder | null>(null);

  const [savedCollegeId, setSavedCollegeId] = useState<string>(() => readSavedCollegeId());
  const [savedOrderRefs, setSavedOrderRefs] = useState<StoredOrderRef[]>(() => readSavedOrders());

  useEffect(() => {
    const controller = new AbortController();

    async function loadMenu() {
      setLoading(true);
      setError(null);

      try {
        const menuItems = await fetchMenuItems(controller.signal);
        setItems(menuItems);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to connect to the canteen server.';
        setError(message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadMenu();

    return () => {
      controller.abort();
    };
  }, [reloadKey]);

  function persistCollegeId(collegeId: string) {
    const normalized = collegeId.trim().toUpperCase();
    setSavedCollegeId(normalized);
    try {
      window.localStorage.setItem(COLLEGE_ID_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors (e.g., private browsing quota)
    }
  }

  function persistOrderRef(order: CreatedOrder) {
    const newRef: StoredOrderRef = {
      id: order.id,
      orderCode: order.orderCode,
      collegeId: order.collegeId,
      studentName: order.studentName,
    };

    setSavedOrderRefs((prev) => {
      const next = [newRef, ...prev.filter((entry) => entry.id !== newRef.id)].slice(0, 20);
      try {
        window.localStorage.setItem(SAVED_ORDERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });

    persistCollegeId(order.collegeId);
  }

  function addToCart(menuItem: MenuItem) {
    if (menuItem.stock_qty <= 0) {
      return;
    }

    setCheckoutError(null);
    setCart((prev) => {
      const existing = prev.find((entry) => entry.item.id === menuItem.id);
      if (existing) {
        if (existing.quantity >= menuItem.stock_qty) {
          return prev;
        }
        return prev.map((entry) =>
          entry.item.id === menuItem.id
            ? { item: menuItem, quantity: entry.quantity + 1 }
            : entry
        );
      }
      return [...prev, { item: menuItem, quantity: 1 }];
    });
  }

  function updateQuantity(menuItemId: number, nextQty: number) {
    setCheckoutError(null);
    setCart((prev) => {
      if (nextQty <= 0) {
        return prev.filter((entry) => entry.item.id !== menuItemId);
      }
      return prev.map((entry) => {
        if (entry.item.id !== menuItemId) {
          return entry;
        }
        const cappedQty = Math.min(nextQty, entry.item.stock_qty);
        return { ...entry, quantity: cappedQty };
      });
    });
  }

  function removeFromCart(menuItemId: number) {
    setCheckoutError(null);
    setCart((prev) => prev.filter((entry) => entry.item.id !== menuItemId));
  }

  function clearCart() {
    setCheckoutError(null);
    setCart([]);
  }

  async function handleCheckout(studentName: string, collegeId: string) {
    setSubmittingOrder(true);
    setCheckoutError(null);

    try {
      const order = await createOrder({
        studentName,
        collegeId,
        items: cart.map((entry) => ({
          menuItemId: entry.item.id,
          quantity: entry.quantity,
        })),
      });

      // Persist order ID, token and college ID so tracking survives navigation & reloads
      persistOrderRef(order);

      // Clear cart ONLY after backend confirms order creation
      setCart([]);
      setShowCart(false);
      setStudentSection('my-orders');
      setTrackedOrder(order);
      // Refresh live stock counts from the backend
      setReloadKey((prev) => prev + 1);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to place order. Please try again.';
      setCheckoutError(message);
      // Refresh menu so user sees latest stock after an insufficient-stock error
      setReloadKey((prev) => prev + 1);
    } finally {
      setSubmittingOrder(false);
    }
  }

  function goToMenu() {
    setStudentSection('menu');
    setTrackedOrder(null);
    setShowCart(false);
    setCheckoutError(null);
  }

  function goToMyOrders() {
    setStudentSection('my-orders');
    setTrackedOrder(null);
    setShowCart(false);
    setCheckoutError(null);
  }

  const cartQtyById = new Map<number, number>();
  let totalCount = 0;
  let totalPaise = 0;

  for (const entry of cart) {
    cartQtyById.set(entry.item.id, entry.quantity);
    totalCount += entry.quantity;
    totalPaise += toPaise(entry.item.price) * entry.quantity;
  }

  const categories = groupByCategory(items);

  return (
    <div className="page">
      <header className="header">
        <div className="header-top">
          <div>
            <h1>JIET Digital Canteen</h1>
            <p className="subtitle">Live menu &amp; available stock</p>
          </div>

          <div className="header-actions">
            <nav className="view-nav" aria-label="Dashboard switcher">
              <button
                type="button"
                className={`nav-tab ${activeView === 'student' ? 'nav-tab-active' : ''}`}
                onClick={() => setActiveView('student')}
              >
                Student
              </button>
              <button
                type="button"
                className={`nav-tab ${activeView === 'kitchen' ? 'nav-tab-active' : ''}`}
                onClick={() => setActiveView('kitchen')}
              >
                Kitchen
              </button>
              <button
                type="button"
                className={`nav-tab ${activeView === 'pickup' ? 'nav-tab-active' : ''}`}
                onClick={() => setActiveView('pickup')}
              >
                Pickup
              </button>
            </nav>

            {activeView === 'student' && (
              <button
                type="button"
                className="cart-toggle-button"
                onClick={() => {
                  if (showCart) {
                    setShowCart(false);
                  } else {
                    setStudentSection('menu');
                    setTrackedOrder(null);
                    setShowCart(true);
                  }
                }}
              >
                {showCart
                  ? '← Back to Menu'
                  : `Cart (${totalCount}) · ${formatPaise(totalPaise)}`}
              </button>
            )}
          </div>
        </div>

        {activeView === 'student' && (
          <nav className="student-subnav" aria-label="Student navigation">
            <button
              type="button"
              className={`subnav-tab ${
                studentSection === 'menu' && !showCart ? 'subnav-tab-active' : ''
              }`}
              onClick={goToMenu}
            >
              Menu
            </button>
            <button
              type="button"
              className={`subnav-tab ${
                studentSection === 'my-orders' && !showCart ? 'subnav-tab-active' : ''
              }`}
              onClick={goToMyOrders}
            >
              My Orders{savedOrderRefs.length > 0 ? ` (${savedOrderRefs.length})` : ''}
            </button>
          </nav>
        )}
      </header>

      <main className="main">
        {activeView === 'kitchen' ? (
          <KitchenDashboard />
        ) : activeView === 'pickup' ? (
          <PickupDashboard />
        ) : showCart ? (
          <CartSection
            cart={cart}
            totalCount={totalCount}
            totalPaise={totalPaise}
            submitting={submittingOrder}
            checkoutError={checkoutError}
            onUpdateQuantity={updateQuantity}
            onRemoveItem={removeFromCart}
            onClearCart={clearCart}
            onBackToMenu={goToMenu}
            onCheckout={handleCheckout}
          />
        ) : studentSection === 'my-orders' ? (
          trackedOrder ? (
            <OrderConfirmation
              order={trackedOrder}
              onBackToMenu={() => setTrackedOrder(null)}
              backLabel="← Back to My Orders"
            />
          ) : (
            <MyOrders
              savedCollegeId={savedCollegeId}
              savedOrderRefs={savedOrderRefs}
              onCollegeIdChange={persistCollegeId}
              onTrackOrder={(order) => setTrackedOrder(order)}
              onBackToMenu={goToMenu}
            />
          )
        ) : (
          <>
            {loading && (
              <div className="state-box" role="status">
                Loading menu...
              </div>
            )}

            {!loading && error && (
              <div className="state-box state-error" role="alert">
                <p className="state-title">Could not load the menu</p>
                <p className="state-detail">{error}</p>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setReloadKey((prev) => prev + 1)}
                >
                  Try Again
                </button>
              </div>
            )}

            {!loading && !error && categories.length === 0 && (
              <div className="state-box">
                No menu items are currently available.
              </div>
            )}

            {!loading &&
              !error &&
              categories.map((group) => (
                <section key={group.name} className="category-section">
                  <h2 className="category-title">{group.name}</h2>
                  <div className="menu-grid">
                    {group.items.map((item) => {
                      const stock = getStockStatus(item.stock_qty);
                      const inCartQty = cartQtyById.get(item.id) ?? 0;
                      const outOfStock = item.stock_qty <= 0;
                      const atMaxStock = inCartQty >= item.stock_qty;

                      return (
                        <article key={item.id} className="menu-card">
                          <div className="card-header">
                            <h3 className="item-name">{item.name}</h3>
                            <span className="item-price">
                              {formatPrice(item.price)}
                            </span>
                          </div>

                          {item.description && (
                            <p className="item-description">{item.description}</p>
                          )}

                          <div className="card-footer">
                            <span className={`stock-badge ${stock.className}`}>
                              {stock.label}
                            </span>

                            {inCartQty === 0 ? (
                              <button
                                type="button"
                                className="add-button"
                                disabled={outOfStock}
                                onClick={() => addToCart(item)}
                              >
                                {outOfStock ? 'Unavailable' : 'Add to Cart'}
                              </button>
                            ) : (
                              <div
                                className="qty-controls"
                                aria-label={`Quantity for ${item.name}`}
                              >
                                <button
                                  type="button"
                                  className="qty-button"
                                  aria-label={`Decrease quantity of ${item.name}`}
                                  onClick={() =>
                                    updateQuantity(item.id, inCartQty - 1)
                                  }
                                >
                                  −
                                </button>
                                <span className="qty-value">{inCartQty}</span>
                                <button
                                  type="button"
                                  className="qty-button"
                                  aria-label={`Increase quantity of ${item.name}`}
                                  disabled={atMaxStock}
                                  onClick={() =>
                                    updateQuantity(item.id, inCartQty + 1)
                                  }
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
