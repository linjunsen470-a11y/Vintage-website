# Finding a staging order in Vendure

Open the [owner console](https://vintage-admin.realismthriftglobal.com/admin/) with the admin Access identity. Check the channel at the top left before comparing prices. Use synthetic customers and orders from [controlled checkout](https://preview.realismthriftglobal.com/test). Public browser receipts stay in the buyer’s tab.

| What you have | Where to look |
| --- | --- |
| Pack title or SKU | **Catalog → Products** finds the parent product. Select **Product variants** and paste the SKU, e.g. `RTG-HD-18A`, to see the sellable variant, enabled status, price with tax and stock. Compare the channel price with a fresh quote. Stock available to buyers excludes reservations. |
| Buyer username | **Customers → Customers** accepts email, last name or postal code. Search for `username@example.invalid` and check the full email. Test buyers share the name Synthetic Tester. |
| Order code | **Sales → Orders** accepts a code, customer last name or transaction ID. Paste the code without the leading # and open the exact match. Compare the customer and currency before taking action. |

## Build a work queue

Clear the search field first. In this Vendure version, typing a search term in Products or Orders replaces other filters in the query. Customer search can broaden matches. For one buyer, clear the search field and use **Add filter → Email address → equals** with their full synthetic email. Use **Product variants** for a combined SKU search and enabled filter.

In **Orders**, choose **Add filter → State**, select **Payment settled** for reserved orders or **Cancelled** for cancellations, then **Apply**. Narrow the queue with **Placed at**. Use **Save as preset** for frequent checks. Custom inspection states may appear as untranslated keys such as `state.awaiting-buyer-approval`. Use the [inspection desk](https://vintage-admin.realismthriftglobal.com/admin/inspection) for inspection and simulated dispatch.

A cancelled order can show a zero total in the list. Open the order and check **Payments** for the original amount, transaction ID and any refunds. Review **Order history** for changes. A cancellation alone does not prove a refund. Keep test orders for audit and never enter real payment or customer details.

## Test a promotion and cancellation

1. In the target channel, open **Marketing → Promotions**. Create an enabled promotion with a unique test coupon code and a 10% order discount. Set dates and usage limits as needed. Keep automatic promotions, combinations and delivery discounts out of this test.
2. At **/test**, add a pack and apply the code. Check the discount, merchandise subtotal, freight, included VAT where applicable and delivered total. Remove the code before switching to a channel that does not offer it. Public quotes show regular prices.
3. Simulate payment. In the console, find that order and check **Order history** for the coupon and payment. Price edits affect subsequent quotes. The payment records the original amount and coupon saving in minor units.
4. Before inspection, select **Cancel test order** in the buyer history. For a single settled dummy payment with no refund, this records a full simulated refund and releases reservations together. Refresh the console and check for a settled refund with the original payment amount, a TEST- transaction ID and the buyer cancellation reason.
5. For staff-initiated partial refunds, use Vendure’s native order detail and check each refund state separately. Pending means unsettled. Refunds alone do not release stock. Refresh buyer history to see the recorded amounts. After any refund, buyer self-cancellation is unavailable. Review remaining adjustments in the owner console. Historical cancellations are never backfilled.

Only the owner’s admin Access audience can use the staging console. Customer sessions can read and cancel their own eligible orders. No staff accounts or live gateways are provisioned.
