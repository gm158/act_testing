USE handatala;

ALTER TABLE order_items
  ADD COLUMN stall_id INT NULL AFTER item_id;

UPDATE order_items oi
JOIN menu_items m ON m.item_id = oi.item_id
SET oi.stall_id = m.stall_id
WHERE oi.stall_id IS NULL;

ALTER TABLE order_items
  MODIFY stall_id INT NOT NULL,
  ADD INDEX idx_order_items_stall (stall_id),
  ADD CONSTRAINT fk_order_items_stall
    FOREIGN KEY (stall_id) REFERENCES stalls(stall_id);

CREATE TABLE stall_order_statuses (
  order_id      VARCHAR(50) NOT NULL,
  stall_id      INT NOT NULL,
  order_status  ENUM('Preparing', 'Ready for pickup', 'Completed', 'Cancelled')
                NOT NULL DEFAULT 'Preparing',
  cancel_reason VARCHAR(255) NULL,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id, stall_id),
  INDEX idx_stall_queue (stall_id, order_status),
  CONSTRAINT fk_stall_queue_order
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  CONSTRAINT fk_stall_queue_stall
    FOREIGN KEY (stall_id) REFERENCES stalls(stall_id)
) ENGINE=InnoDB;

INSERT INTO stall_order_statuses (order_id, stall_id, order_status, cancel_reason)
SELECT DISTINCT o.order_id, oi.stall_id, o.order_status, o.cancel_reason
FROM orders o
JOIN order_items oi ON oi.order_id = o.order_id;
