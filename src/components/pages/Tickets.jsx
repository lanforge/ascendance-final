import React, { useState, useEffect } from 'react';
import { ticketsAPI } from '../../services/api';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Plus, 
  MoreVertical, 
  AlertCircle, 
  Clock, 
  CheckCircle2, 
  Ticket as TicketIcon
} from 'lucide-react';

export default function Tickets() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const response = await ticketsAPI.getTickets({ limit: 100, page: 1, sort: 'createdAt:desc' });
      if (response.success) {
        setTickets(response.tickets || []);
      }
    } catch (error) {
      console.error('Error fetching tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusStyle = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'open') return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    if (s.includes('progress')) return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
    if (s === 'resolved' || s === 'closed') return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
  };

  const getStatusIcon = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'open') return <AlertCircle className="w-3.5 h-3.5" />;
    if (s.includes('progress')) return <Clock className="w-3.5 h-3.5" />;
    if (s === 'resolved' || s === 'closed') return <CheckCircle2 className="w-3.5 h-3.5" />;
    return <TicketIcon className="w-3.5 h-3.5" />;
  };

  const filteredTickets = tickets.filter(ticket => {
    const username = ticket.userId?.username || ticket.discordUsername || 'Unknown';
    const matchesSearch = username.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (ticket.title || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || (ticket.status || '').toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: tickets.length,
    open: tickets.filter(t => t.status === 'open').length,
    inProgress: tickets.filter(t => t.status?.toLowerCase().includes('progress')).length,
    resolved: tickets.filter(t => t.status === 'resolved' || t.status === 'closed').length
  };

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-8rem)]">
      <div>
        <h1 className="text-3xl font-bold text-slate-50 tracking-tight">Ticket Center</h1>
        <p className="text-slate-400 mt-1">Manage and respond to customer support tickets.</p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 flex-shrink-0">
        {[
          { label: 'Total Tickets', value: stats.total, color: 'text-indigo-400' },
          { label: 'Open', value: stats.open, color: 'text-amber-500' },
          { label: 'In Progress', value: stats.inProgress, color: 'text-blue-400' },
          { label: 'Resolved', value: stats.resolved, color: 'text-emerald-500' }
        ].map((stat, i) => (
          <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <h4 className={`text-2xl font-bold mb-1 ${stat.color}`}>{stat.value}</h4>
            <p className="text-sm font-medium text-slate-400">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Table Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col flex-1 min-h-0 overflow-hidden shadow-sm">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-slate-900/50">
          <div className="flex flex-col sm:flex-row gap-3 flex-1 w-full">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input 
                type="text" 
                placeholder="Search tickets..." 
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
              <option value="open">Open</option>
              <option value="in-progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
          <button className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20">
            <Plus className="w-4 h-4" />
            New Ticket
          </button>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="w-16 h-16 rounded-full bg-slate-800/50 flex items-center justify-center mb-4">
                <TicketIcon className="w-8 h-8 text-slate-500" />
              </div>
              <h3 className="text-lg font-medium text-slate-300 mb-1">No tickets found</h3>
              <p className="text-slate-500 text-sm max-w-sm">Try adjusting your search or filter to find what you're looking for.</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 z-10">
                <tr>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">User</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Subject</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Time</th>
                  <th className="px-6 py-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredTickets.map((ticket) => {
                  const username = ticket.userId?.username || ticket.discordUsername || 'Unknown';
                  return (
                    <tr 
                      key={ticket.ticketId || ticket._id} 
                      onClick={() => navigate(`/tickets/${ticket.ticketId || ticket._id}`)}
                      className="group hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-xs uppercase border border-indigo-500/20">
                            {username[0]}
                          </div>
                          <span className="font-medium text-slate-200">{username}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-slate-300 line-clamp-1">{ticket.title || 'No Subject'}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusStyle(ticket.status)}`}>
                          {getStatusIcon(ticket.status)}
                          <span className="capitalize">{ticket.status || 'Unknown'}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500">
                        {new Date(ticket.createdAt).toLocaleDateString()}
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
