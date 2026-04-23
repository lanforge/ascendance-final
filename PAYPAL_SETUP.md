# PayPal Invoice Payment Setup Guide

This guide will help you set up PayPal payment integration for the customer-facing invoice checkout page.

## 1. Install PayPal React SDK

Run the following command to install the PayPal React SDK:

```bash
npm install @paypal/react-paypal-js
```

## 2. Get PayPal API Credentials

1. Go to [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/)
2. Log in with your PayPal account
3. Navigate to "Apps & Credentials"
4. Create a new app or use an existing one
5. Copy your **Client ID** (you'll need this for the frontend)
6. For production, you'll also need the **Secret** (backend only, not included in frontend)

## 3. Configure Environment Variables

### Frontend (.env in root directory)

Create or update your `.env` file in the root directory with:

```env
REACT_APP_PAYPAL_CLIENT_ID=your_paypal_client_id_here
```

**Important:** 
- For development/testing, use the **Sandbox Client ID**
- For production, use the **Live Client ID**

### Backend (.env in backend directory)

The backend doesn't need PayPal credentials since we're using client-side PayPal integration. The payment is processed by PayPal on the frontend, and we just record the transaction on the backend.

## 4. Testing the Integration

### Using PayPal Sandbox (Test Mode)

1. Get your Sandbox Client ID from PayPal Developer Dashboard
2. Add it to your `.env` file
3. Use PayPal Sandbox test accounts for testing:
   - Go to [Sandbox Accounts](https://developer.paypal.com/dashboard/accounts)
   - Create or use existing test buyer and seller accounts
   - Use these credentials when testing payments

### Test Payment Flow

1. Create an invoice in the admin panel or trigger auto-generation via ticket
2. Navigate to the invoice checkout page: `http://localhost:3000/invoice-checkout?invoice=INV-202604-0001`
3. Click "Pay with PayPal"
4. Log in with your sandbox buyer account
5. Complete the payment
6. Verify the invoice status is updated to "paid" in the admin panel
7. Check Discord for payment notification (if invoice is linked to a ticket)

## 5. Production Deployment

When deploying to production:

1. Switch from Sandbox to Live credentials in PayPal Dashboard
2. Update `REACT_APP_PAYPAL_CLIENT_ID` with your Live Client ID
3. Test thoroughly with real PayPal accounts (use small amounts first)
4. Ensure your backend API is accessible from your frontend domain
5. Consider setting up PayPal webhooks for additional payment verification (optional)

## 6. Invoice URLs

Invoices can be accessed via:
- **Admin Panel:** `http://localhost:3000/invoices` (requires authentication)
- **Customer Checkout:** `http://localhost:3000/invoice-checkout?invoice=INVOICE_NUMBER` (public, no auth required)

Example: `http://localhost:3000/invoice-checkout?invoice=INV-202604-0001`

## 7. Payment Flow

1. Customer receives invoice link (via Discord DM, email, etc.)
2. Customer opens invoice checkout page
3. Customer reviews invoice details
4. Customer clicks "Pay with PayPal" button
5. PayPal modal/redirect opens
6. Customer completes payment with PayPal
7. PayPal returns to your site
8. Frontend sends payment data to backend API (`POST /api/payments`)
9. Backend records payment and updates invoice status
10. Backend sends Discord notification if invoice is linked to a ticket
11. Customer sees success message

## 8. Troubleshooting

### PayPal Buttons Not Showing
- Check that `REACT_APP_PAYPAL_CLIENT_ID` is set correctly
- Verify the PayPal SDK is installed
- Check browser console for errors

### Payment Not Recording
- Check network tab for API errors
- Verify backend API is running and accessible
- Check backend logs for error messages

### Invoice Not Found
- Verify invoice number is correct
- Check that invoice exists in database
- Ensure invoice hasn't been deleted

### Discord Notification Not Sending
- Verify invoice has a `ticketId` field
- Check that Discord bot is online
- Verify ticket channel still exists
- Check backend logs for Discord errors

## 9. Security Considerations

- **Client ID is public:** The PayPal Client ID is safe to expose in the frontend
- **Never expose Secret:** Keep your PayPal Secret key secure and only on the backend
- **Validate payments:** Always verify payment amounts match invoice totals
- **Use HTTPS:** In production, always use HTTPS for payment pages
- **Invoice verification:** The backend verifies invoice exists and isn't already paid

## 10. Additional Features (Optional)

Consider implementing:
- Email notifications when invoices are paid
- PDF invoice generation
- Payment receipts
- Refund handling through PayPal API
- Recurring payments/subscriptions
- Multiple payment method support

## Support

For PayPal integration issues:
- [PayPal Developer Documentation](https://developer.paypal.com/docs/)
- [PayPal React SDK GitHub](https://github.com/paypal/react-paypal-js)
- [PayPal Developer Community](https://www.paypal-community.com/t5/Developer-tools/ct-p/developer-tools)