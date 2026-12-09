USE handatala;

CREATE TABLE IF NOT EXISTS stalls (
  stall_id INT AUTO_INCREMENT PRIMARY KEY,
  name     VARCHAR(60) NOT NULL UNIQUE
) ENGINE=InnoDB;

ALTER TABLE users
  MODIFY role ENUM('customer', 'admin', 'staff', 'stall_admin') NOT NULL DEFAULT 'customer',
  ADD COLUMN stall_id INT NULL AFTER role,
  ADD INDEX idx_users_stall (stall_id),
  ADD CONSTRAINT fk_users_stall
    FOREIGN KEY (stall_id) REFERENCES stalls(stall_id);

ALTER TABLE menu_items
  ADD COLUMN stall_id INT NULL AFTER stall;

INSERT INTO stalls (name)
SELECT DISTINCT COALESCE(NULLIF(TRIM(stall), ''), 'Stall 01')
FROM menu_items
ON DUPLICATE KEY UPDATE name = VALUES(name);

UPDATE menu_items AS m
JOIN stalls AS s
  ON s.name = COALESCE(NULLIF(TRIM(m.stall), ''), 'Stall 01')
SET m.stall_id = s.stall_id
WHERE m.stall_id IS NULL;

ALTER TABLE menu_items
  MODIFY stall_id INT NOT NULL,
  ADD INDEX idx_menu_stall (stall_id),
  ADD CONSTRAINT fk_menu_items_stall
    FOREIGN KEY (stall_id) REFERENCES stalls(stall_id);
