-- Indexes for foreign keys and the columns that access rules and the catalogue filter on.
-- Postgres does not index foreign keys by itself; without these, each lookup scans the table.
create index if not exists stones_seller_id_idx on stones (seller_id);
create index if not exists stones_status_created_idx on stones (status, created_at desc);
create index if not exists enquiries_stone_id_idx on enquiries (stone_id);
create index if not exists enquiries_buyer_id_idx on enquiries (buyer_id);
create index if not exists orders_stone_id_idx on orders (stone_id);
create index if not exists orders_buyer_id_idx on orders (buyer_id);
