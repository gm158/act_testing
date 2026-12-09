-- 1. Database
CREATE DATABASE IF NOT EXISTS handatala
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE handatala;

-- Dedicated user for the application
CREATE USER IF NOT EXISTS 'handatala'@'localhost' IDENTIFIED BY 'Michark';
GRANT ALL PRIVILEGES ON handatala.* TO 'handatala'@'localhost';
FLUSH PRIVILEGES;

-- 1. Stalls
CREATE TABLE stalls (
  stall_id INT AUTO_INCREMENT PRIMARY KEY,
  name     VARCHAR(60) NOT NULL UNIQUE
) ENGINE=InnoDB;

INSERT INTO stalls (name) VALUES
  ('Stall 01'), ('Stall 02'), ('Stall 03'), ('Stall 04');

-- 1. Users
CREATE TABLE users (
  user_id       INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  role          ENUM('customer', 'admin', 'staff', 'stall_admin') NOT NULL DEFAULT 'customer',
  stall_id      INT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_stall (stall_id),
  FOREIGN KEY (stall_id) REFERENCES stalls(stall_id)
) ENGINE=InnoDB;

-- 2. Categories
CREATE TABLE categories (
  category_id   INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(50) NOT NULL UNIQUE,
  active        BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

-- 3. Menu Items
CREATE TABLE menu_items (
  item_id       INT AUTO_INCREMENT PRIMARY KEY,
  category_id   INT NOT NULL,
  name          VARCHAR(120) NOT NULL,
  description   TEXT,
  stall         VARCHAR(60) NOT NULL DEFAULT 'Stall 01',
  stall_id      INT NOT NULL,
  image_url     MEDIUMTEXT NULL,
  price         DECIMAL(10,2) NOT NULL,
  stock_quantity INT NOT NULL DEFAULT 0,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (category_id) REFERENCES categories(category_id),
  INDEX idx_menu_stall (stall_id),
  FOREIGN KEY (stall_id) REFERENCES stalls(stall_id)
) ENGINE=InnoDB;

-- 4. Orders
CREATE TABLE orders (
  order_id        VARCHAR(50) PRIMARY KEY,
  tracking_id     VARCHAR(50) NOT NULL UNIQUE, 
  user_id         INT NOT NULL,
  notes           TEXT NULL,
  total_amount    DECIMAL(10,2) NOT NULL,
  payment_status  ENUM('Pending', 'Paid', 'Failed') DEFAULT 'Pending',
  payment_method  VARCHAR(30) NOT NULL DEFAULT 'Cash',
  order_status    ENUM('Preparing', 'Ready for pickup', 'Completed', 'Cancelled') DEFAULT 'Preparing',
  cancel_reason   VARCHAR(255) NULL,
  idempotency_key VARCHAR(120) NOT NULL UNIQUE,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;

-- 5. OrderItem Entity (Subtotal auto-calculates)
CREATE TABLE order_items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id      VARCHAR(50) NOT NULL,
  item_id       INT NOT NULL,
  stall_id      INT NOT NULL,
  quantity      INT NOT NULL,
  unit_price    DECIMAL(10,2) NOT NULL,
  subtotal      DECIMAL(10,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  INDEX idx_order_items_stall (stall_id),
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES menu_items(item_id),
  FOREIGN KEY (stall_id) REFERENCES stalls(stall_id)
) ENGINE=InnoDB;

CREATE TABLE stall_order_statuses (
  order_id      VARCHAR(50) NOT NULL,
  stall_id      INT NOT NULL,
  order_status  ENUM('Preparing', 'Ready for pickup', 'Completed', 'Cancelled')
                NOT NULL DEFAULT 'Preparing',
  cancel_reason VARCHAR(255) NULL,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id, stall_id),
  INDEX idx_stall_queue (stall_id, order_status),
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (stall_id) REFERENCES stalls(stall_id)
) ENGINE=InnoDB;

-- 6. Inventory Entity
CREATE TABLE inventory (
  inventory_id INT AUTO_INCREMENT PRIMARY KEY,
  item_id      INT NOT NULL UNIQUE,
  quantity     INT NOT NULL DEFAULT 0,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES menu_items(item_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. Payment Entity
CREATE TABLE payments (
  payment_id        INT AUTO_INCREMENT PRIMARY KEY,
  order_id          VARCHAR(50) NOT NULL,
  gateway_reference VARCHAR(120),
  amount            DECIMAL(10,2) NOT NULL,
  status            ENUM('Pending', 'Success', 'Failed', 'Refunded') DEFAULT 'Pending',
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. SyncRecord Entity (Offline Sync Logs)
CREATE TABLE sync_records (
  sync_id     INT AUTO_INCREMENT PRIMARY KEY,
  local_id    VARCHAR(120) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  operation   VARCHAR(50) NOT NULL,
  sync_status ENUM('pending', 'synced', 'failed') DEFAULT 'pending',
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 9. Idempotency Key Entity (for safe retries)
CREATE TABLE idempotency_keys (
  idem_key      VARCHAR(120) NOT NULL PRIMARY KEY,
  response_json JSON         NOT NULL,
  created_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_idem_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE auth_sessions (
  session_id BIGINT AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_auth_sessions_expiry (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE INDEX idx_orders_tracking ON orders(tracking_id);
CREATE INDEX idx_orders_status ON orders(order_status);
CREATE INDEX idx_orders_created ON orders(created_at);
CREATE INDEX idx_menu_category ON menu_items(category_id);
CREATE INDEX idx_payment_gateway_ref ON payments(gateway_reference);

-- Seed data for testing
INSERT INTO users (name, email, role, password_hash) VALUES 
('System Administrator', 'admin@handatala.com', 'admin', 'scrypt$483d0e035fb2ffd16d427dc4a072cfcd$330a999ee9e9789a947fadf2072025e77f3a77b659200ff153eb8aab20bb68bfecaefd7dfeb4fe85efa613ae003be55c73e0723becd1e795619efca6ec6071c1'),
('Sample Customer', 'customer@handatala.com', 'customer', 'scrypt$4d8be9c665dba77e8c94d5a16af08f94$5f0d0f7a26f73d0f176351897f65280cf90bfd8714c72aa077f0d0901980a6cf3d569666aaf36b00a06eb0a5e09283ff2bb7619ebd86da8cc39c5a78dd73f8eb');

INSERT INTO categories (name) VALUES ('Meals'), ('Snacks'), ('Drinks'), ('Desserts');

INSERT INTO menu_items (category_id, name, description, price, stock_quantity, stall, stall_id, image_url) VALUES 
(2, 'Hamburger na makunat', 'Juicy burger', 35.00, 21, 'Stall 02', (SELECT stall_id FROM stalls WHERE name = 'Stall 02'), 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600'),
(1, 'Classic Cheeseburger', 'With cheese', 65.00, 14, 'Stall 01', (SELECT stall_id FROM stalls WHERE name = 'Stall 01'), 'https://images.unsplash.com/photo-1550547660-d9450f859349?w=600'),
(1, 'Chicken Rice Meal', 'Crispy chicken', 75.00, 8, 'Stall 03', (SELECT stall_id FROM stalls WHERE name = 'Stall 03'), 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600'),
(2, 'French Fries', 'Crispy fries', 40.00, 4, 'Stall 02', (SELECT stall_id FROM stalls WHERE name = 'Stall 02'), 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600'),
(3, 'Iced Milk Tea', 'Sweet and cold', 45.00, 18, 'Stall 04', (SELECT stall_id FROM stalls WHERE name = 'Stall 04'), 'https://images.unsplash.com/photo-1558857563-b371033873b8?w=600'),
(1, 'Pancit Canton', 'Stir-fried noodles', 55.00, 12, 'Stall 01', (SELECT stall_id FROM stalls WHERE name = 'Stall 01'), 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=600'),
(4, 'Chocolate Donut', 'Sweet pastry', 25.00, 3, 'Stall 04', (SELECT stall_id FROM stalls WHERE name = 'Stall 04'), 'https://images.unsplash.com/photo-1551024506-0bc0f0b1f4b2?w=600'),
(3, 'Iced Coffee', 'Strong and cold', 50.00, 20, 'Stall 03', (SELECT stall_id FROM stalls WHERE name = 'Stall 03'), 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=600');

INSERT INTO inventory (item_id, quantity) 
SELECT item_id, stock_quantity FROM menu_items;
