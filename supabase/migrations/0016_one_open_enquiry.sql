-- One open enquiry per stone and buyer, enforced by the database so two tabs or a double click cannot make repeats.
-- Repeats sent before this rule are closed, keeping each buyer's oldest open enquiry on that stone.
update enquiries e set status = 'closed'
where e.kind = 'enquiry' and e.status = 'open'
  and exists (
    select 1 from enquiries o
    where o.kind = 'enquiry' and o.status = 'open' and o.stone_id = e.stone_id and o.buyer_id = e.buyer_id
      and (o.created_at, o.id) < (e.created_at, e.id)
  );

create unique index if not exists enquiries_one_open_per_buyer
  on enquiries (stone_id, buyer_id) where kind = 'enquiry' and status = 'open';
