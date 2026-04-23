import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { invoicesAPI } from '../../services/api';
import { 
  ArrowLeft, FileText, CheckCircle2, XCircle, Clock, 
  DollarSign, Send, Printer, User, ShieldAlert, CreditCard
} from 'lucide-react';

export default function InvoiceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchInvoice();
  }, [id]);

  const fetchInvoice = async () => {
    setLoading(true);
    try {
      const response = await invoicesAPI.getInvoice(id);
      if (response.success) {
        setInvoice(response.invoice);
      } else if (response.data) {
        setInvoice(response.data);
      }
    } catch (error) {
      console.error('Error fetching invoice details:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this invoice?')) {
      try {
        await invoicesAPI.deleteInvoice(id);
        navigate(-1);
      } catch (error) {
        console.error('Error deleting invoice:', error);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold text-slate-50">Invoice Not Found</h2>
        <button onClick={() => navigate(-1)} className="mt-4 text-indigo-400 hover:underline">Go Back</button>
      </div>
    );
  }

  const getStatusStyle = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    if (s === 'pending') return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    if (s === 'cancelled' || s === 'overdue') return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
    return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
  };

  const getStatusIcon = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'paid') return <CheckCircle2 className="w-4 h-4" />;
    if (s === 'pending') return <Clock className="w-4 h-4" />;
    if (s === 'cancelled' || s === 'overdue') return <XCircle className="w-4 h-4" />;
    return <FileText className="w-4 h-4" />;
  };

  const username = invoice.customer?.username || invoice.customerEmail || 'Unknown Customer';

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight flex items-center gap-3">
              Invoice {invoice.invoiceNumber || id.substring(0,8).toUpperCase()}
            </h1>
            <p className="text-slate-400 mt-1 flex items-center gap-2 text-sm">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs border uppercase tracking-widest font-semibold ${getStatusStyle(invoice.status)}`}>
                {getStatusIcon(invoice.status)}
                {invoice.status || 'Unknown'}
              </span>
              <span>•</span>
              <span>{new Date(invoice.createdAt).toLocaleDateString()}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button 
            onClick={() => window.print()}
            className="px-4 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">Print</span>
          </button>
          <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2 shadow-sm shadow-indigo-500/20">
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send Reminder</span>
          </button>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="p-8 sm:p-12">
          {/* Invoice Header */}
          <div className="flex flex-col md:flex-row justify-between items-start gap-8 mb-12">
            <div>
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white font-bold text-xl mb-4">
                A
              </div>
              <h2 className="text-xl font-bold text-slate-200">Ascendance LLC</h2>
              <p className="text-slate-500 mt-1">123 Business Road<br/>Suite 100<br/>Tech City, TC 12345</p>
              <p className="text-slate-500 mt-2">support@ascendance.com</p>
            </div>
            <div className="text-left md:text-right">
              <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Billed To</h3>
              <button 
                onClick={() => navigate(`/users/${invoice.customerId?._id || invoice.discordUserId || ''}`)}
                className="text-lg font-bold text-slate-200 flex items-center md:justify-end gap-2 hover:text-indigo-400 hover:underline transition-colors w-full"
              >
                <User className="w-4 h-4 text-slate-500" />
                {username}
              </button>
              {invoice.customerEmail && <p className="text-slate-500 mt-1">{invoice.customerEmail}</p>}
              {invoice.customerDiscord && <p className="text-slate-500 flex items-center md:justify-end gap-1 mt-1"><ShieldAlert className="w-3 h-3" /> {invoice.customerDiscord}</p>}
            </div>
          </div>

          {/* Invoice Items */}
          <div className="border border-slate-800 rounded-xl overflow-hidden mb-8">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-950 border-b border-slate-800">
                <tr>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-400 uppercase tracking-wider">Description</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {invoice.items && invoice.items.length > 0 ? (
                  invoice.items.map((item, i) => (
                    <tr key={i} className="bg-slate-900">
                      <td className="px-6 py-4 text-slate-300">{item.description}</td>
                      <td className="px-6 py-4 text-slate-300 text-right font-medium">${Number(item.amount).toFixed(2)}</td>
                    </tr>
                  ))
                ) : (
                  <tr className="bg-slate-900">
                    <td className="px-6 py-4 text-slate-300">{invoice.description || 'Service rendering'}</td>
                    <td className="px-6 py-4 text-slate-300 text-right font-medium">${Number(invoice.amount).toFixed(2)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-8">
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 max-w-xs">
              <p className="text-sm text-slate-400 font-medium mb-1">Payment Method</p>
              <p className="text-slate-300 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-slate-500" />
                {invoice.paymentMethod || 'Credit Card / PayPal'}
              </p>
            </div>
            
            <div className="w-full md:w-64 space-y-3">
              <div className="flex justify-between text-sm text-slate-400">
                <span>Subtotal</span>
                <span>${Number(invoice.subtotal).toFixed(2)}</span>
              </div>
              {invoice.tax > 0 && (
                <div className="flex justify-between text-sm text-slate-400">
                  <span>Tax</span>
                  <span>${Number(invoice.tax).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm text-slate-400">
                <span>Processing Fee (3%)</span>
                <span>${Number(invoice.paymentProcessingSurcharge || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center border-t border-slate-800 pt-3">
                <span className="text-slate-300 font-bold uppercase tracking-wider text-sm">Total</span>
                <span className="text-2xl font-bold text-indigo-400 flex items-start">
                  <DollarSign className="w-4 h-4 mt-1" />
                  {Number(invoice.total).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
        
        <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex justify-between items-center">
          <p className="text-xs text-slate-500">Invoice ID: {invoice._id || invoice.id}</p>
          <button 
            onClick={handleDelete}
            className="text-xs text-rose-500 hover:text-rose-400 font-medium transition-colors"
          >
            Delete Invoice
          </button>
        </div>
      </div>
    </div>
  );
}
