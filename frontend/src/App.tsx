import { useEffect, useState } from 'react';
import {
  fetchCurrentUser,
  getStoredToken,
  setStoredToken,
} from './api/authApi';
import { fetchMenuItems } from './api/menuApi';
import { createOrder } from './api/orderApi';
import { AdminPanel } from './components/AdminPanel';
import { CartSection } from './components/CartSection';
import { KitchenDashboard } from './components/KitchenDashboard';
import { LoginPage } from './components/LoginPage';
import { MyOrders } from './components/MyOrders';
import { OrderConfirmation } from './components/OrderConfirmation';
import { PickupDashboard } from './components/PickupDashboard';
import type { AuthUser, UserRole } from './types/auth';
import type { CartItem } from './types/cart';
import type { MenuItem } from './types/menu';
import type { CreatedOrder, TrackedOrder } from './types/order';
import './App.css';

type ActiveView = 'student' | 'kitchen' | 'pickup' | 'admin';

interface CategoryGroup {
  name: string;
  items: MenuItem[];
}

function defaultViewForRole(role: UserRole): ActiveView {
  switch (role) {
    case 'kitchen':
      return 'kitchen';
    case 'pickup':
      return 'pickup';
    case 'admin':
      return 'admin';
    default:
      return 'student';
  }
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
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(getStoredToken())
  );
  const [showLogin, setShowLogin] = useState<boolean>(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);

  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const [activeView, setActiveView] = useState<ActiveView>('student');
  const [studentSection, setStudentSection] = useState<'menu' | 'my-orders'>('menu');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState<boolean>(false);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<CreatedOrder | TrackedOrder | null>(null);

  // Restore existing login session on page load
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      return;
    }

    let active = true;
    fetchCurrentUser()
      .then((user) => {
        if (!active) return;
        setCurrentUser(user);
        setActiveView(defaultViewForRole(user.role));
      })
      .catch(() => {
        if (!active) return;
        setStoredToken(null);
        setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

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

  function handleAuthenticated(token: string, user: AuthUser) {
    setStoredToken(token);
    setCurrentUser(user);
    setShowLogin(false);
    setLoginNotice(null);
    setActiveView(defaultViewForRole(user.role));
    setCheckoutError(null);
  }

  function handleLogout() {
    setStoredToken(null);
    setCurrentUser(null);
    setActiveView('student');
    setStudentSection('menu');
    setTrackedOrder(null);
    setShowCart(false);
    setCheckoutError(null);
    setShowLogin(false);
  }

  function promptLogin(message?: string) {
    setLoginNotice(message || null);
    setShowLogin(true);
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

  async function handleCheckout() {
    if (!currentUser || currentUser.role !== 'student') {
      promptLogin('Please sign in with a student account to place your order.');
      return;
    }

    setSubmittingOrder(true);
    setCheckoutError(null);

    try {
      const order = await createOrder({
        items: cart.map((entry) => ({
          menuItemId: entry.item.id,
          quantity: entry.quantity,
        })),
      });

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
    setActiveView('student');
    setShowLogin(false);
    setStudentSection('menu');
    setTrackedOrder(null);
    setShowCart(false);
    setCheckoutError(null);
  }

  function goToMyOrders() {
    if (!currentUser || currentUser.role !== 'student') {
      promptLogin('Please sign in with a student account to view your orders.');
      return;
    }
    setActiveView('student');
    setShowLogin(false);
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

  // Role-based visible dashboard tabs
  const canSeeStudent = !currentUser || currentUser.role === 'student';
  const canSeeKitchen =
    currentUser?.role === 'kitchen' || currentUser?.role === 'admin';
  const canSeePickup =
    currentUser?.role === 'pickup' || currentUser?.role === 'admin';
  const canSeeAdmin = currentUser?.role === 'admin';

  const resolvedView: ActiveView =
    (activeView === 'kitchen' && !canSeeKitchen) ||
    (activeView === 'pickup' && !canSeePickup) ||
    (activeView === 'admin' && !canSeeAdmin) ||
    (activeView === 'student' && !canSeeStudent)
      ? currentUser
        ? defaultViewForRole(currentUser.role)
        : 'student'
      : activeView;

  return (
    <div className="page">
      <header className="header">
        <div className="header-top">
          <div>
            <h1>JIET Digital Canteen</h1>
            <p className="subtitle">Live menu &amp; available stock</p>
          </div>

          <div className="header-actions">
            {currentUser && (canSeeKitchen || canSeePickup || canSeeAdmin) && (
              <nav className="view-nav" aria-label="Dashboard switcher">
                {canSeeStudent && (
                  <button
                    type="button"
                    className={`nav-tab ${resolvedView === 'student' && !showLogin ? 'nav-tab-active' : ''}`}
                    onClick={() => {
                      setShowLogin(false);
                      setActiveView('student');
                    }}
                  >
                    Student
                  </button>
                )}
                {canSeeKitchen && (
                  <button
                    type="button"
                    className={`nav-tab ${resolvedView === 'kitchen' && !showLogin ? 'nav-tab-active' : ''}`}
                    onClick={() => {
                      setShowLogin(false);
                      setActiveView('kitchen');
                    }}
                  >
                    Kitchen
                  </button>
                )}
                {canSeePickup && (
                  <button
                    type="button"
                    className={`nav-tab ${resolvedView === 'pickup' && !showLogin ? 'nav-tab-active' : ''}`}
                    onClick={() => {
                      setShowLogin(false);
                      setActiveView('pickup');
                    }}
                  >
                    Pickup
                  </button>
                )}
                {canSeeAdmin && (
                  <button
                    type="button"
                    className={`nav-tab ${resolvedView === 'admin' && !showLogin ? 'nav-tab-active' : ''}`}
                    onClick={() => {
                      setShowLogin(false);
                      setActiveView('admin');
                    }}
                  >
                    Admin
                  </button>
                )}
              </nav>
            )}

            {canSeeStudent && !showLogin && (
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

            {currentUser ? (
              <div className="user-bar">
                <span className="user-chip">
                  <strong>{currentUser.fullName}</strong>
                  <span className={`role-tag role-${currentUser.role}`}>
                    {currentUser.role}
                  </span>
                </span>
                <button
                  type="button"
                  className="refresh-button"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="refresh-button"
                onClick={() => promptLogin()}
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {canSeeStudent && !showLogin && (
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
              My Orders
            </button>
          </nav>
        )}
      </header>

      <main className="main">
        {authChecking ? (
          <div className="state-box" role="status">
            Checking session...
          </div>
        ) : showLogin ? (
          <LoginPage
            notice={loginNotice}
            onAuthenticated={handleAuthenticated}
            onCancel={canSeeStudent ? () => setShowLogin(false) : undefined}
          />
        ) : resolvedView === 'kitchen' && canSeeKitchen ? (
          <KitchenDashboard />
        ) : resolvedView === 'pickup' && canSeePickup ? (
          <PickupDashboard />
        ) : resolvedView === 'admin' && canSeeAdmin && currentUser ? (
          <AdminPanel currentUser={currentUser} />
        ) : showCart ? (
          <CartSection
            cart={cart}
            totalCount={totalCount}
            totalPaise={totalPaise}
            submitting={submittingOrder}
            checkoutError={checkoutError}
            currentUser={currentUser}
            onUpdateQuantity={updateQuantity}
            onRemoveItem={removeFromCart}
            onClearCart={clearCart}
            onBackToMenu={goToMenu}
            onCheckout={handleCheckout}
            onRequireLogin={() =>
              promptLogin('Sign in with a student account to complete checkout.')
            }
          />
        ) : studentSection === 'my-orders' && currentUser?.role === 'student' ? (
          trackedOrder ? (
            <OrderConfirmation
              order={trackedOrder}
              onBackToMenu={() => setTrackedOrder(null)}
              backLabel="← Back to My Orders"
            />
          ) : (
            <MyOrders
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
