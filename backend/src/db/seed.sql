-- ============================================================================
-- JIET Digital Canteen Management System
-- Sample Seed Data (Categories & Menu Items)
--
-- Safe to re-run: skips existing categories and menu items so duplicates are
-- not created and live stock_qty values are not overwritten.
-- Note: User accounts are NOT seeded here (they will be created with proper
-- bcrypt password hashes during the authentication phase).
-- ============================================================================

USE jiet_canteen;

-- ----------------------------------------------------------------------------
-- Categories
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO categories (name, display_order, is_active) VALUES
  ('Snacks', 1, TRUE),
  ('Fast Food', 2, TRUE),
  ('Tea & Coffee', 3, TRUE),
  ('Cold Beverages', 4, TRUE),
  ('Meals & Combos', 5, TRUE);

-- ----------------------------------------------------------------------------
-- Menu Items (realistic JIET canteen sample items, prices in INR)
-- ----------------------------------------------------------------------------

-- Snacks
INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Samosa', 'Crispy potato-stuffed pastry served with chutney', 15.00, 50, TRUE
FROM categories c
WHERE c.name = 'Snacks'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Samosa'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Bread Pakora', 'Spiced potato filling dipped in gram flour batter', 20.00, 30, TRUE
FROM categories c
WHERE c.name = 'Snacks'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Bread Pakora'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Veg Puff', 'Baked flaky puff with savory vegetable filling', 20.00, 35, TRUE
FROM categories c
WHERE c.name = 'Snacks'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Veg Puff'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Aloo Paratha', 'Whole wheat stuffed flatbread served with curd and pickle', 40.00, 25, TRUE
FROM categories c
WHERE c.name = 'Snacks'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Aloo Paratha'
  );

-- Fast Food
INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Masala Maggi', 'Hot noodles cooked with classic masala and veggies', 35.00, 40, TRUE
FROM categories c
WHERE c.name = 'Fast Food'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Masala Maggi'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Veg Grilled Sandwich', 'Toasted sandwich with fresh vegetables and green chutney', 50.00, 25, TRUE
FROM categories c
WHERE c.name = 'Fast Food'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Veg Grilled Sandwich'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Veg Burger', 'Crispy veg patty with lettuce, tomato, and mayo', 55.00, 20, TRUE
FROM categories c
WHERE c.name = 'Fast Food'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Veg Burger'
  );

-- Tea & Coffee
INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Masala Chai', 'Freshly brewed Indian spiced milk tea', 15.00, 80, TRUE
FROM categories c
WHERE c.name = 'Tea & Coffee'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Masala Chai'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Hot Coffee', 'Classic milk coffee served hot', 25.00, 50, TRUE
FROM categories c
WHERE c.name = 'Tea & Coffee'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Hot Coffee'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Cold Coffee', 'Chilled blended coffee topped with light froth', 50.00, 30, TRUE
FROM categories c
WHERE c.name = 'Tea & Coffee'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Cold Coffee'
  );

-- Cold Beverages
INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Nimbu Pani', 'Refreshing chilled sweet and salted lemon drink', 20.00, 40, TRUE
FROM categories c
WHERE c.name = 'Cold Beverages'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Nimbu Pani'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Mango Lassi', 'Sweet yogurt drink blended with mango pulp', 40.00, 25, TRUE
FROM categories c
WHERE c.name = 'Cold Beverages'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Mango Lassi'
  );

-- Meals & Combos
INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Chole Bhature', 'Spiced chickpea curry served with two fluffy bhature', 60.00, 20, TRUE
FROM categories c
WHERE c.name = 'Meals & Combos'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Chole Bhature'
  );

INSERT INTO menu_items (category_id, name, description, price, stock_qty, is_available)
SELECT c.id, 'Rajma Chawal', 'Comforting red kidney bean curry served with steamed rice', 65.00, 25, TRUE
FROM categories c
WHERE c.name = 'Meals & Combos'
  AND NOT EXISTS (
    SELECT 1 FROM menu_items m WHERE m.category_id = c.id AND m.name = 'Rajma Chawal'
  );
