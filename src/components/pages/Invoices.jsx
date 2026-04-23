import React, { useState, useEffect } from 'react';
import { invoicesAPI } from '../../services/api';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Plus, 
  MoreVertical, 
  FileText,
  DollarSign,
  CheckCircle2,
  Clock,
  XCircle,
  Link as LinkIcon
} from 'lucide-react';

export default function Invoices() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    fetchInvoices();
  }, []);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const response = await invoicesAPI.getInvoices({ limit: 100, page: 1 });
      if (response.success) {
        setInvoices(response.invoices || []);
      }
    } catch (error) {
      console.error('Error fetching invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusStyle = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    if (s === 'pending') return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    if (s === 'cancelled' || s === 'overdue') return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
    return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
  };

  const getStatusIcon = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'paid') return <CheckCircle2 className="w-3.5 h-3.5" />;
    if (s === 'pending') return <Clock className="w-3.5 h-3.5" />;
    if (s === 'cancelled' || s === 'overdue') return <XCircle className="w-3.5 h-3.5" />;
    return <FileText className="w-3.5 h-3.5" />;
  };

  const filteredInvoices = invoices.filter(inv => {
    const username = inv.customer?.username || inv.customerEmail || 'Unknown';
    const matchesSearch = username.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (inv.invoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || (inv.status || '').toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-8rem)]">
      <div>
        <h1 className="text-3xl font-bold text-slate-50 tracking-tight">Invoices</h1>
        <p className="text-slate-400 mt-1">Manage billing, payments, and financial records.</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col flex-1 min-h-0 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-slate-900/50">
          <div className="flex flex-col sm:flex-row gap-3 flex-1 w-full">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input 
                type="text" 
                placeholder="Search invoices..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 outline-none transition-all"
              />
            </div>
            <select 
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 min-w-[120px]"
            >
              <option value="All">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <button className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20">
            <Plus className="w-4 h-4" />
            Create Invoice
          </button>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="w-16 h-16 rounded-full bg-slate-800/50 flex items-center justify-center mb-4">
                <DollarSign className="w-8 h-8 text-slate-500" />
              </div>
              <h3 className="text-lg font-medium text-slate-300 mb-1">No invoices found</h3>
              <p className="text-slate-500 text-sm max-w-sm">Create a new invoice or adjust your search criteria.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 z-10">
                <tr>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Invoice #</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Customer</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredInvoices.map((inv) => {
                  const username = inv.customer?.username || inv.customerEmail || 'Unknown';
                  return (
                    <tr 
                      key={inv._id || inv.id} 
                      onClick={() => navigate(`/invoices/${inv._id || inv.id}`)}
                      className="group hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <span className="font-medium text-indigo-400">{inv.invoiceNumber || 'INV-0000'}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-medium text-slate-200">{username}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-medium text-slate-200">${(inv.amount || 0).toFixed(2)}</span>
                        <span className="text-xs text-slate-500 ml-1 uppercase">{inv.currency || 'USD'}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusStyle(inv.status)}`}>
                          {getStatusIcon(inv.status)}
                          <span className="capitalize">{inv.status || 'Pending'}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">
                        {new Date(inv.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4">
                        <button className="p-1 rounded-md text-slate-500 hover:text-slate-300 hover:bg-slate-700 opacity-0 group-hover:opacity-100 transition-all">
                          <MoreVertical className="w-5 h-5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
