# Online payments (switched off)

Buyers can pay an order on Razorpay's own hosted page (UPI, card or net banking), so no card details or outside scripts touch this site. Razorpay tells the site through a signed webhook, which only records the payment; an admin still marks the order paid under Admin → Payments, where the Razorpay payment id is filled in for them. A payment for the wrong amount or currency is flagged there instead.

It stays off until both switches are on:

1. Server: `ONLINE_PAYMENTS=on`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` set in Vercel.
2. Database: `update payment_settings set online_checkout = true;` (after migration 0025).

In Razorpay, add a webhook to `<site>/api/payments/razorpay` with the same webhook secret and the events `payment_link.paid`, `payment_link.expired` and `payment_link.cancelled`. Try it with `rzp_test_` keys on a preview deployment first. To switch off again, set `online_checkout = false` or remove `ONLINE_PAYMENTS`.
