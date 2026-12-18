USE game_marketplace;

ALTER TABLE orders
  ADD INDEX idx_orders_created_at (created_at),
  ADD INDEX idx_orders_status_payment (status, payment_status);

ALTER TABLE order_items
  ADD INDEX idx_order_items_order_id (order_id);

ALTER TABLE payments
  ADD INDEX idx_payments_status (status),
  ADD INDEX idx_payments_paid_at (paid_at);