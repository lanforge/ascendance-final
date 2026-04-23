import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { invoicesAPI, paymentsAPI } from '../../services/api';
import { Receipt, CheckCircle2, ShieldCheck, DollarSign } from 'lucide-react';
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";

export default function InvoiceCheckout() {
  const [searchParams] = useSearchParams();
  const queryInvoiceId = searchParams.get('invoice') || searchParams.get('id');
  
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (queryInvoiceId) {
      fetchInvoiceDetails();
    } else {
      setLoading(false);
      setError('No invoice ID provided.');
    }
  }, [queryInvoiceId]);

  const fetchInvoiceDetails = async () => {
    try {
      const response = await invoicesAPI.getInvoice(queryInvoiceId);
      if (response.success) {
        setInvoice(response.invoice);
      } else {
        setError('Invoice not found or could not be loaded.');
      }
    } catch (err) {
      setError('Invoice not found or could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  const handlePayPalApprove = async (data, actions) => {
    setPaymentProcessing(true);
    try {
      const order = await actions.order.capture();
      
      const response = await paymentsAPI.createPayment({
        invoiceId: invoice._id,
        amount: invoice.total,
        paymentMethod: 'paypal',
        transactionId: order.purchase_units[0]?.payments?.captures?.[0]?.id || order.id,
        paymentStatus: 'completed',
        paypalOrderId: order.id,
        payerEmail: order.payer.email_address,
        payerName: `${order.payer.name.given_name} ${order.payer.name.surname}`
      });
      
      if (response.success) {
        setSuccess(true);
      } else {
        setError(response.message || 'Payment processing failed');
      }
    } catch (err) {
      console.error(err);
      setError('An error occurred during payment processing.');
    } finally {
      setPaymentProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 max-w-md w-full text-center shadow-2xl">
          <h2 className="text-2xl font-bold text-slate-50 mb-2">Error Loading Invoice</h2>
          <p className="text-slate-400 mb-8">{error}</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 max-w-md w-full text-center shadow-2xl">
          <div className="w-20 h-20 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-10 h-10 text-emerald-500" />
          </div>
          <h2 className="text-2xl font-bold text-slate-50 mb-2">Payment Successful</h2>
          <p className="text-slate-400 mb-8">
            Thank you for your payment of <span className="text-slate-200 font-semibold">${invoice.total?.toFixed(2)}</span> for invoice {invoice.invoiceNumber}.
          </p>
          <button 
            onClick={() => window.close()}
            className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors"
          >
            Close Window
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 py-12">
      <div className="w-full max-w-5xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Side: Invoice Details */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col">
            <div className="p-6 sm:p-8 flex-grow">
              <div className="flex justify-between items-start mb-8">
                <div>
                  <img src="https://ascendance.gg/logo.png" alt="Ascendance" className="h-10 object-contain mb-8" />
                  <p className="text-sm font-medium text-slate-400">Invoice Number</p>
                  <p className="text-xl font-bold text-slate-200 mt-1">{invoice.invoiceNumber}</p>
                  <p className="text-sm text-slate-500 mt-2">Billed to: {invoice.customerName || invoice.customerEmail}</p>
                </div>
                <div className="p-3 bg-indigo-500/10 rounded-xl text-indigo-400 hidden sm:block">
                  <Receipt className="w-6 h-6" />
                </div>
              </div>

              <div className="mb-8">
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-800 pb-2">Invoice Items</h3>
                <div className="space-y-3">
                  {invoice.items && invoice.items.length > 0 ? (
                    invoice.items.map((item, i) => (
                      <div key={i} className="flex justify-between items-center">
                        <span className="text-slate-300">{item.description}</span>
                        <span className="text-slate-200 font-medium">${Number(item.amount).toFixed(2)}</span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-300">{invoice.description || 'Service rendering'}</span>
                      <span className="text-slate-200 font-medium">${Number(invoice.amount || invoice.subtotal).toFixed(2)}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-800 pt-6">
                <div className="flex justify-between items-center text-slate-400 mb-3 text-sm">
                  <span>Subtotal</span>
                  <span>${Number(invoice.subtotal).toFixed(2)}</span>
                </div>
                {invoice.tax > 0 && (
                  <div className="flex justify-between items-center text-slate-400 mb-3 text-sm">
                    <span>Tax</span>
                    <span>${Number(invoice.tax).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-slate-400 mb-6 text-sm">
                  <span>Processing Fee (3%)</span>
                  <span>${Number(invoice.paymentProcessingSurcharge || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-end border-t border-slate-800 pt-4">
                  <span className="text-slate-300 font-medium">Total Amount Due</span>
                  <span className="text-3xl font-bold text-slate-50 flex items-start">
                    <DollarSign className="w-5 h-5 mt-1 text-slate-400" />
                    {Number(invoice.total).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
            <div className="bg-slate-950 p-4 border-t border-slate-800">
              <p className="text-xs text-center text-slate-500">
                Invoice ID: {invoice._id}
              </p>
            </div>
          </div>

          {/* Right Side: Payment Checkout */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col justify-center p-6 sm:p-8">
            <h2 className="text-xl font-bold text-slate-200 mb-6 text-center">Payment Method</h2>
            
            {invoice.paymentStatus === 'paid' ? (
              <div className="w-full py-6 px-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-xl font-bold text-lg flex flex-col items-center justify-center gap-3">
                <CheckCircle2 className="w-12 h-12 mb-2" />
                This invoice is already paid
              </div>
            ) : (
              <div className="w-full relative z-10">
                {paymentProcessing && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/80 rounded-xl backdrop-blur-sm">
                    <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-indigo-400 font-medium animate-pulse mt-4">Processing Payment...</p>
                  </div>
                )}
                <PayPalScriptProvider options={{ 
                  "client-id": import.meta.env.VITE_PAYPAL_CLIENT_ID || "test",
                  currency: invoice.currency || "USD" 
                }}>
                  <PayPalButtons
                    style={{ layout: "vertical", color: "blue", shape: "rect", label: "pay" }}
                    createOrder={(data, actions) => {
                      return actions.order.create({
                        application_context: {
                          shipping_preference: "NO_SHIPPING"
                        },
                        purchase_units: [
                          {
                            amount: {
                              value: invoice.total.toFixed(2),
                            },
                            description: `Invoice ${invoice.invoiceNumber}`,
                          },
                        ],
                      });
                    }}
                    onApprove={handlePayPalApprove}
                    onError={(err) => {
                      console.error('PayPal Checkout onError', err);
                      setError('An error occurred with PayPal checkout.');
                    }}
                  />
                </PayPalScriptProvider>
              </div>
            )}
            
            {invoice.paymentStatus !== 'paid' && (
              <div className="mt-8 text-center">
                <p className="text-xs text-slate-500">
                  Payments are securely processed by PayPal. <br/>We do not store your full card details.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
