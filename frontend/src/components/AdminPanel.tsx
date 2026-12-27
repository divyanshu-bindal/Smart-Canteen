import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  adjustInventoryStock,
  createMenuItem,
  deleteMenuItem,
  fetchAdminCategories,
  fetchAdminInventory,
  fetchAdminMenuItems,
  fetchAdminOrders,
  toggleMenuItemAvailability,
  updateMenuItem,
} from '../api/adminApi';
import {
  createStaffUser,
  fetchAllUsers,
  updateUserActiveStatus,
} from '../api/authApi';
import type {
  AdminCategory,
  AdminInventoryItem,
  AdminMenuItem,
  AdminOrder,
  AdminOrderCounts,
} from '../types/admin';
import type { AuthUser, ManagedUser } from '../types/auth';
import type { OrderStatus } from '../types/order';

type AdminTab = 'menu' | 'inventory' | 'users' | 'orders';

interface AdminPanelProps {
  currentUser: AuthUser;
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; className: string }
> = {
  pending_payment: { label: 'Pending Payment', className: 'status-pending' },
  paid: { label: 'Paid', className: 'status-paid' },
  preparing: { label: 'Preparing', className: 'status-preparing' },
  ready: { label: 'Ready', className: 'status-ready' },
  collected: { label: 'Collected', className: 'status-collected' },
  expired: { label: 'Expired', className: 'status-expired' },
  cancelled: { label: 'Cancelled', className: 'status-cancelled' },
};

const ORDER_FILTER_OPTIONS: Array<{ value: 'all' | OrderStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending_payment', label: 'Pending Payment' },
  { value: 'paid', label: 'Paid' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready', label: 'Ready' },
  { value: 'collected', label: 'Collected' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
];

function formatPrice(value: string): string {
  const num = Number(value);
  return Number.isNaN(num) ? `₹${value}` : `₹${num.toFixed(2)}`;
}

function formatTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminPanel({ currentUser }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('menu');

  // Shared feedback banner
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Menu state
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [menuItems, setMenuItems] = useState<AdminMenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [menuCategoryId, setMenuCategoryId] = useState<string>('');
  const [menuName, setMenuName] = useState('');
  const [menuDescription, setMenuDescription] = useState('');
  const [menuPrice, setMenuPrice] = useState('');
  const [menuStockQty, setMenuStockQty] = useState('0');
  const [menuImageUrl, setMenuImageUrl] = useState('');
  const [menuAvailable, setMenuAvailable] = useState(true);
  const [menuSubmitting, setMenuSubmitting] = useState(false);
  const [menuBusyId, setMenuBusyId] = useState<number | null>(null);

  // Inventory state
  const [inventoryItems, setInventoryItems] = useState<AdminInventoryItem[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryBusyId, setInventoryBusyId] = useState<number | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});

  // Users state
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userBusyId, setUserBusyId] = useState<number | null>(null);
  const [staffFullName, setStaffFullName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'kitchen' | 'pickup' | 'admin'>('kitchen');
  const [staffSubmitting, setStaffSubmitting] = useState(false);

  // Orders state
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderCounts, setOrderCounts] = useState<AdminOrderCounts>({
    all: 0,
    pending_payment: 0,
    paid: 0,
    preparing: 0,
    ready: 0,
    collected: 0,
    expired: 0,
    cancelled: 0,
  });
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');

  function clearFeedback() {
    setBannerError(null);
    setBannerSuccess(null);
  }

  function resetMenuForm() {
    setEditingItemId(null);
    setMenuName('');
    setMenuDescription('');
    setMenuPrice('');
    setMenuStockQty('0');
    setMenuImageUrl('');
    setMenuAvailable(true);
    if (categories.length > 0 && !menuCategoryId) {
      setMenuCategoryId(String(categories[0].id));
    }
  }

  const loadMenuData = useCallback(async () => {
    setMenuLoading(true);
    try {
      const [catList, itemList] = await Promise.all([
        fetchAdminCategories(),
        fetchAdminMenuItems(),
      ]);
      setCategories(catList);
      setMenuItems(itemList);
      setMenuCategoryId((prev) =>
        prev || (catList.length > 0 ? String(catList[0].id) : '')
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to load menu data.'
      );
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const loadInventoryData = useCallback(async () => {
    setInventoryLoading(true);
    try {
      const list = await fetchAdminInventory();
      setInventoryItems(list);
      setStockDrafts((prev) => {
        const next: Record<number, string> = {};
        for (const item of list) {
          next[item.id] = prev[item.id] ?? String(item.stockQty);
        }
        return next;
      });
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to load inventory.'
      );
    } finally {
      setInventoryLoading(false);
    }
  }, []);

  const loadUsersData = useCallback(async () => {
    setUsersLoading(true);
    try {
      const list = await fetchAllUsers();
      setUsers(list);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to load users.'
      );
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadOrdersData = useCallback(
    async (status: 'all' | OrderStatus = orderStatusFilter, search = orderSearch) => {
      setOrdersLoading(true);
      try {
        const result = await fetchAdminOrders(status, search);
        setOrders(result.orders);
        setOrderCounts(result.counts);
      } catch (err) {
        setBannerError(
          err instanceof Error ? err.message : 'Failed to load orders.'
        );
      } finally {
        setOrdersLoading(false);
      }
    },
    [orderStatusFilter, orderSearch]
  );

  useEffect(() => {
    clearFeedback();
    if (activeTab === 'menu') {
      loadMenuData();
    } else if (activeTab === 'inventory') {
      loadInventoryData();
    } else if (activeTab === 'users') {
      loadUsersData();
    } else if (activeTab === 'orders') {
      loadOrdersData(orderStatusFilter, orderSearch);
    }
  }, [activeTab, loadMenuData, loadInventoryData, loadUsersData, loadOrdersData]);

  // Menu handlers
  function startEditingItem(item: AdminMenuItem) {
    clearFeedback();
    setEditingItemId(item.id);
    setMenuCategoryId(String(item.categoryId));
    setMenuName(item.name);
    setMenuDescription(item.description || '');
    setMenuPrice(Number(item.price).toFixed(2));
    setMenuStockQty(String(item.stockQty));
    setMenuImageUrl(item.imageUrl || '');
    setMenuAvailable(item.isAvailable);
  }

  async function handleMenuSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();

    const categoryId = Number(menuCategoryId);
    const price = Number(menuPrice);
    const stockQty = Number(menuStockQty);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      setBannerError('Please select a category.');
      return;
    }
    if (menuName.trim().length < 2) {
      setBannerError('Item name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setBannerError('Please enter a valid non-negative price.');
      return;
    }
    if (
      editingItemId === null &&
      (!Number.isInteger(stockQty) || stockQty < 0)
    ) {
      setBannerError('Initial stock must be a non-negative whole number.');
      return;
    }

    setMenuSubmitting(true);
    try {
      if (editingItemId === null) {
        const created = await createMenuItem({
          categoryId,
          name: menuName.trim(),
          description: menuDescription.trim() || undefined,
          price,
          stockQty,
          isAvailable: menuAvailable,
          imageUrl: menuImageUrl.trim() || undefined,
        });
        setBannerSuccess(`Created menu item "${created.name}".`);
      } else {
        const updated = await updateMenuItem(editingItemId, {
          categoryId,
          name: menuName.trim(),
          description: menuDescription.trim() || undefined,
          price,
          isAvailable: menuAvailable,
          imageUrl: menuImageUrl.trim() || undefined,
        });
        setBannerSuccess(`Updated menu item "${updated.name}".`);
      }
      resetMenuForm();
      await loadMenuData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to save menu item.'
      );
    } finally {
      setMenuSubmitting(false);
    }
  }

  async function handleToggleAvailability(item: AdminMenuItem) {
    clearFeedback();
    setMenuBusyId(item.id);
    try {
      const nextState = !item.isAvailable;
      await toggleMenuItemAvailability(item.id, nextState);
      setBannerSuccess(
        `"${item.name}" is now ${nextState ? 'enabled' : 'disabled'}.`
      );
      await loadMenuData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to update availability.'
      );
    } finally {
      setMenuBusyId(null);
    }
  }

  async function handleDeleteMenuItem(item: AdminMenuItem) {
    const confirmed = window.confirm(
      `Delete "${item.name}"? Items with past orders cannot be deleted and should be disabled instead.`
    );
    if (!confirmed) return;

    clearFeedback();
    setMenuBusyId(item.id);
    try {
      const msg = await deleteMenuItem(item.id);
      if (editingItemId === item.id) {
        resetMenuForm();
      }
      setBannerSuccess(msg);
      await loadMenuData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to delete menu item.'
      );
    } finally {
      setMenuBusyId(null);
    }
  }

  // Inventory handlers
  async function handleIncrementStock(item: AdminInventoryItem, delta: number) {
    clearFeedback();
    setInventoryBusyId(item.id);
    try {
      const updated = await adjustInventoryStock(item.id, {
        mode: 'increment',
        delta,
      });
      setStockDrafts((prev) => ({
        ...prev,
        [item.id]: String(updated.stockQty),
      }));
      setBannerSuccess(
        `Updated "${item.name}" stock to ${updated.stockQty} (${delta > 0 ? `+${delta}` : delta}).`
      );
      await loadInventoryData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to update stock.'
      );
    } finally {
      setInventoryBusyId(null);
    }
  }

  async function handleSetStock(item: AdminInventoryItem) {
    clearFeedback();
    const raw = stockDrafts[item.id] ?? '';
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setBannerError(
        `Enter a valid non-negative whole number for "${item.name}".`
      );
      return;
    }

    setInventoryBusyId(item.id);
    try {
      const updated = await adjustInventoryStock(item.id, {
        mode: 'set',
        stockQty: parsed,
      });
      setBannerSuccess(
        `Set available stock for "${item.name}" to ${updated.stockQty}.`
      );
      await loadInventoryData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to set stock.'
      );
    } finally {
      setInventoryBusyId(null);
    }
  }

  // User handlers
  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    setStaffSubmitting(true);

    try {
      const created = await createStaffUser({
        fullName: staffFullName.trim(),
        username: staffUsername.trim().toUpperCase(),
        email: staffEmail.trim() || undefined,
        password: staffPassword,
        role: staffRole,
      });
      setBannerSuccess(
        `Created ${created.role} account "${created.collegeId || created.email}".`
      );
      setStaffFullName('');
      setStaffUsername('');
      setStaffEmail('');
      setStaffPassword('');
      await loadUsersData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to create staff account.'
      );
    } finally {
      setStaffSubmitting(false);
    }
  }

  async function handleToggleUserStatus(user: ManagedUser) {
    clearFeedback();
    const nextActive = !user.isActive;
    setUserBusyId(user.id);
    try {
      const updated = await updateUserActiveStatus(user.id, nextActive);
      setBannerSuccess(
        `Account "${updated.collegeId || updated.email}" is now ${
          updated.isActive ? 'active' : 'inactive'
        }.`
      );
      await loadUsersData();
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Failed to update account status.'
      );
    } finally {
      setUserBusyId(null);
    }
  }

  function handleRefreshCurrentTab() {
    clearFeedback();
    if (activeTab === 'menu') loadMenuData();
    else if (activeTab === 'inventory') loadInventoryData();
    else if (activeTab === 'users') loadUsersData();
    else loadOrdersData(orderStatusFilter, orderSearch);
  }

  function handleOrdersSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    loadOrdersData(orderStatusFilter, orderSearch);
  }

  // Inventory KPIs
  const lowStockCount = inventoryItems.filter(
    (item) => item.stockQty > 0 && item.stockQty <= 10
  ).length;
  const outOfStockCount = inventoryItems.filter(
    (item) => item.stockQty === 0
  ).length;
  const totalReservedQty = inventoryItems.reduce(
    (sum, item) => sum + item.activeReservedQty,
    0
  );

  const isLoading =
    (activeTab === 'menu' && menuLoading) ||
    (activeTab === 'inventory' && inventoryLoading) ||
    (activeTab === 'users' && usersLoading) ||
    (activeTab === 'orders' && ordersLoading);

  return (
    <section className="kitchen-container" aria-label="Admin dashboard">
      <div className="kitchen-toolbar">
        <div>
          <h2 className="category-title">Admin Dashboard</h2>
          <p className="kitchen-meta">
            Manage menu items, live inventory, user accounts, and all orders
          </p>
        </div>

        <button
          type="button"
          className="refresh-button"
          disabled={isLoading}
          onClick={handleRefreshCurrentTab}
        >
          {isLoading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <nav className="admin-tabs" aria-label="Admin sections">
        {(
          [
            { id: 'menu', label: 'Menu Management' },
            { id: 'inventory', label: 'Inventory' },
            { id: 'users', label: 'Users & Staff' },
            { id: 'orders', label: `Orders (${orderCounts.all})` },
          ] as Array<{ id: AdminTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`subnav-tab ${
              activeTab === tab.id ? 'subnav-tab-active' : ''
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {bannerSuccess && (
        <div className="payment-success-banner" role="status">
          {bannerSuccess}
        </div>
      )}

      {bannerError && (
        <div className="inline-error" role="alert">
          {bannerError}
        </div>
      )}

      {/* ---------------- MENU TAB ---------------- */}
      {activeTab === 'menu' && (
        <div className="admin-grid">
          <div className="order-summary">
            <div className="admin-card-title-row">
              <h3 className="summary-title">
                {editingItemId === null ? 'Add Menu Item' : `Edit Item #${editingItemId}`}
              </h3>
              {editingItemId !== null && (
                <button
                  type="button"
                  className="text-button"
                  onClick={resetMenuForm}
                >
                  Cancel
                </button>
              )}
            </div>

            <form className="checkout-form" onSubmit={handleMenuSubmit}>
              <div className="form-field">
                <label htmlFor="menu-category">Category</label>
                <select
                  id="menu-category"
                  className="form-select"
                  value={menuCategoryId}
                  onChange={(e) => setMenuCategoryId(e.target.value)}
                  disabled={menuSubmitting || categories.length === 0}
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                      {cat.isActive ? '' : ' (Inactive)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="menu-name">Item Name</label>
                <input
                  id="menu-name"
                  type="text"
                  value={menuName}
                  onChange={(e) => setMenuName(e.target.value)}
                  placeholder="e.g., Masala Dosa"
                  maxLength={100}
                  disabled={menuSubmitting}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="menu-description">Description (optional)</label>
                <input
                  id="menu-description"
                  type="text"
                  value={menuDescription}
                  onChange={(e) => setMenuDescription(e.target.value)}
                  placeholder="Short description"
                  maxLength={255}
                  disabled={menuSubmitting}
                />
              </div>

              <div className="admin-form-row">
                <div className="form-field">
                  <label htmlFor="menu-price">Price (₹)</label>
                  <input
                    id="menu-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={menuPrice}
                    onChange={(e) => setMenuPrice(e.target.value)}
                    placeholder="40.00"
                    disabled={menuSubmitting}
                    required
                  />
                </div>

                {editingItemId === null && (
                  <div className="form-field">
                    <label htmlFor="menu-stock">Initial Stock</label>
                    <input
                      id="menu-stock"
                      type="number"
                      min="0"
                      step="1"
                      value={menuStockQty}
                      onChange={(e) => setMenuStockQty(e.target.value)}
                      disabled={menuSubmitting}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="menu-image">Image URL (optional)</label>
                <input
                  id="menu-image"
                  type="text"
                  value={menuImageUrl}
                  onChange={(e) => setMenuImageUrl(e.target.value)}
                  placeholder="https://..."
                  maxLength={255}
                  disabled={menuSubmitting}
                />
              </div>

              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  checked={menuAvailable}
                  onChange={(e) => setMenuAvailable(e.target.checked)}
                  disabled={menuSubmitting}
                />
                <span>Available on student menu</span>
              </label>

              {editingItemId !== null && (
                <p className="summary-note">
                  To update stock safely without affecting active reservations, use the Inventory tab.
                </p>
              )}

              <button
                type="submit"
                className="primary-button summary-checkout-btn"
                disabled={menuSubmitting}
              >
                {menuSubmitting
                  ? 'Saving...'
                  : editingItemId === null
                    ? 'Create Menu Item'
                    : 'Save Changes'}
              </button>
            </form>
          </div>

          <div className="order-summary">
            <h3 className="summary-title">Menu Items ({menuItems.length})</h3>
            {menuLoading && menuItems.length === 0 ? (
              <p className="tracking-note">Loading menu items...</p>
            ) : menuItems.length === 0 ? (
              <p className="tracking-note">No menu items found.</p>
            ) : (
              <div className="admin-list-scroll">
                {menuItems.map((item) => {
                  const busy = menuBusyId === item.id;
                  return (
                    <div key={item.id} className="admin-item-row">
                      <div className="admin-item-info">
                        <div className="admin-item-headline">
                          <strong>{item.name}</strong>
                          <span className="admin-price-tag">
                            {formatPrice(item.price)}
                          </span>
                          <span
                            className={`stock-badge ${
                              item.isAvailable ? 'stock-ok' : 'stock-out'
                            }`}
                          >
                            {item.isAvailable ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>
                        <div className="kitchen-time">
                          {item.category} · Stock: {item.stockQty}
                          {item.description ? ` · ${item.description}` : ''}
                        </div>
                      </div>

                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className="refresh-button"
                          disabled={busy}
                          onClick={() => startEditingItem(item)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="refresh-button"
                          disabled={busy}
                          onClick={() => handleToggleAvailability(item)}
                        >
                          {item.isAvailable ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="remove-button"
                          disabled={busy}
                          onClick={() => handleDeleteMenuItem(item)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- INVENTORY TAB ---------------- */}
      {activeTab === 'inventory' && (
        <div className="admin-section-stack">
          <div className="admin-kpi-grid">
            <div className="admin-kpi-card">
              <span className="meta-label">Total Items</span>
              <strong className="admin-kpi-value">{inventoryItems.length}</strong>
            </div>
            <div className="admin-kpi-card">
              <span className="meta-label">Low Stock (1–10)</span>
              <strong className="admin-kpi-value kpi-warn">{lowStockCount}</strong>
            </div>
            <div className="admin-kpi-card">
              <span className="meta-label">Out of Stock</span>
              <strong className="admin-kpi-value kpi-danger">{outOfStockCount}</strong>
            </div>
            <div className="admin-kpi-card">
              <span className="meta-label">Active Reservations</span>
              <strong className="admin-kpi-value kpi-info">{totalReservedQty}</strong>
            </div>
          </div>

          <div className="order-summary">
            <h3 className="summary-title">Live Inventory</h3>
            <p className="summary-note" style={{ textAlign: 'left' }}>
              Available stock reflects quantities left after active 5-minute checkout reservations. Use +5/+10 to restock incrementally.
            </p>

            {inventoryLoading && inventoryItems.length === 0 ? (
              <p className="tracking-note">Loading inventory...</p>
            ) : inventoryItems.length === 0 ? (
              <p className="tracking-note">No items found.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Category</th>
                      <th>Available</th>
                      <th>Reserved</th>
                      <th>Quick Restock</th>
                      <th>Set Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventoryItems.map((item) => {
                      const busy = inventoryBusyId === item.id;
                      const stockClass =
                        item.stockQty === 0
                          ? 'stock-out'
                          : item.stockQty <= 10
                            ? 'stock-low'
                            : 'stock-ok';
                      return (
                        <tr key={item.id}>
                          <td>
                            <strong>{item.name}</strong>
                            {!item.isAvailable && (
                              <span className="kitchen-time"> (Disabled)</span>
                            )}
                          </td>
                          <td>{item.category}</td>
                          <td>
                            <span className={`stock-badge ${stockClass}`}>
                              {item.stockQty}
                            </span>
                          </td>
                          <td>{item.activeReservedQty}</td>
                          <td>
                            <div className="admin-inline-btns">
                              <button
                                type="button"
                                className="refresh-button"
                                disabled={busy || item.stockQty === 0}
                                onClick={() => handleIncrementStock(item, -1)}
                              >
                                −1
                              </button>
                              <button
                                type="button"
                                className="refresh-button"
                                disabled={busy}
                                onClick={() => handleIncrementStock(item, 5)}
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                className="refresh-button"
                                disabled={busy}
                                onClick={() => handleIncrementStock(item, 10)}
                              >
                                +10
                              </button>
                            </div>
                          </td>
                          <td>
                            <div className="admin-inline-btns">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Set stock for ${item.name}`}
                                className="admin-stock-input"
                                value={stockDrafts[item.id] ?? String(item.stockQty)}
                                disabled={busy}
                                onChange={(e) =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                              />
                              <button
                                type="button"
                                className="primary-button"
                                disabled={busy}
                                onClick={() => handleSetStock(item)}
                              >
                                Set
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- USERS TAB ---------------- */}
      {activeTab === 'users' && (
        <div className="admin-grid">
          <div className="order-summary">
            <h3 className="summary-title">Create Staff Account</h3>
            <form className="checkout-form" onSubmit={handleCreateStaff}>
              <div className="form-field">
                <label htmlFor="staff-name">Full Name</label>
                <input
                  id="staff-name"
                  type="text"
                  value={staffFullName}
                  onChange={(e) => setStaffFullName(e.target.value)}
                  placeholder="e.g., Kitchen Counter 1"
                  disabled={staffSubmitting}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="staff-username">Username / ID</label>
                <input
                  id="staff-username"
                  type="text"
                  value={staffUsername}
                  onChange={(e) => setStaffUsername(e.target.value)}
                  placeholder="e.g., KITCHEN01"
                  disabled={staffSubmitting}
                  required
                />
              </div>

              <div className="form-field">
                <label htmlFor="staff-email">Email (optional)</label>
                <input
                  id="staff-email"
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="e.g., kitchen01@jiet.local"
                  disabled={staffSubmitting}
                />
              </div>

              <div className="form-field">
                <label htmlFor="staff-role">Role</label>
                <select
                  id="staff-role"
                  className="form-select"
                  value={staffRole}
                  onChange={(e) =>
                    setStaffRole(
                      e.target.value as 'kitchen' | 'pickup' | 'admin'
                    )
                  }
                  disabled={staffSubmitting}
                >
                  <option value="kitchen">Kitchen Staff</option>
                  <option value="pickup">Pickup Staff</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="staff-password">Password (min 8 chars)</label>
                <input
                  id="staff-password"
                  type="password"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Set a strong password"
                  disabled={staffSubmitting}
                  required
                />
              </div>

              <button
                type="submit"
                className="primary-button summary-checkout-btn"
                disabled={staffSubmitting}
              >
                {staffSubmitting ? 'Creating...' : 'Create Account'}
              </button>
            </form>
          </div>

          <div className="order-summary">
            <h3 className="summary-title">Existing Accounts ({users.length})</h3>
            {usersLoading && users.length === 0 ? (
              <p className="tracking-note">Loading users...</p>
            ) : users.length === 0 ? (
              <p className="tracking-note">No users found.</p>
            ) : (
              <div className="admin-users-list">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const busy = userBusyId === u.id;
                  return (
                    <div
                      key={u.id}
                      className={`admin-user-row ${
                        u.isActive ? '' : 'admin-user-inactive'
                      }`}
                    >
                      <div className="admin-item-info">
                        <div className="admin-item-headline">
                          <strong>{u.fullName}</strong>
                          <span className={`status-pill role-badge role-${u.role}`}>
                            {u.role}
                          </span>
                          <span
                            className={`stock-badge ${
                              u.isActive ? 'stock-ok' : 'stock-out'
                            }`}
                          >
                            {u.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <div className="kitchen-time">
                          {u.collegeId || '—'} · {u.email}
                        </div>
                      </div>

                      <div className="admin-row-actions">
                        {isSelf ? (
                          <span className="kitchen-time">Current user</span>
                        ) : (
                          <button
                            type="button"
                            className={u.isActive ? 'remove-button' : 'refresh-button'}
                            disabled={busy}
                            onClick={() => handleToggleUserStatus(u)}
                          >
                            {busy
                              ? 'Saving...'
                              : u.isActive
                                ? 'Deactivate'
                                : 'Activate'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- ORDERS TAB ---------------- */}
      {activeTab === 'orders' && (
        <div className="admin-section-stack">
          <div className="order-summary">
            <div className="admin-orders-controls">
              <div className="admin-status-chips">
                {ORDER_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`subnav-tab admin-filter-chip ${
                      orderStatusFilter === opt.value ? 'subnav-tab-active' : ''
                    }`}
                    onClick={() => {
                      setOrderStatusFilter(opt.value);
                      loadOrdersData(opt.value, orderSearch);
                    }}
                  >
                    {opt.label} ({orderCounts[opt.value]})
                  </button>
                ))}
              </div>

              <form
                className="admin-order-search-form"
                onSubmit={handleOrdersSearchSubmit}
              >
                <input
                  type="search"
                  className="pickup-search-input"
                  placeholder="Search token, student name, or ID..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                <button
                  type="submit"
                  className="primary-button"
                  disabled={ordersLoading}
                >
                  Search
                </button>
              </form>
            </div>
          </div>

          {ordersLoading && orders.length === 0 ? (
            <div className="state-box">Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="state-box">No orders match the current filter.</div>
          ) : (
            <div className="kitchen-grid">
              {orders.map((order) => {
                const statusMeta = ORDER_STATUS_META[order.status] ?? {
                  label: order.status,
                  className: 'status-pending',
                };
                return (
                  <article key={order.id} className="my-order-card">
                    <div className="kitchen-card-header">
                      <div>
                        <h3 className="kitchen-token">{order.orderCode}</h3>
                        <span className="kitchen-time">
                          {order.studentName}
                          {order.collegeId ? ` (${order.collegeId})` : ''}
                        </span>
                      </div>
                      <span className={`status-pill ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <ul className="kitchen-items-list">
                      {order.items.map((item) => (
                        <li key={item.id} className="my-order-item-row">
                          <span>
                            <strong>{item.quantity}×</strong> {item.name}
                          </span>
                          <span>{formatPrice(item.lineTotal)}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="my-order-footer">
                      <span className="kitchen-time">
                        {formatTimestamp(order.createdAt)}
                      </span>
                      <span className="my-order-total">
                        {formatPrice(order.totalAmount)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
