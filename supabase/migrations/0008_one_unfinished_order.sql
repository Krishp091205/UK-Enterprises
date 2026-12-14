-- At most one unfinished order per stone (closes the check-then-insert race in admin createOrder).
create unique index orders_one_unfinished_per_stone on orders (stone_id) where status <> 'paid_out';
