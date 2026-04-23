import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ticketsAPI, adminAPI, invoicesAPI } from '../../services/api';
import { 
  ArrowLeft, MessageSquare, Clock, AlertCircle, CheckCircle2, 
  Send, Save, User, Receipt, Ticket as TicketIcon
} from 'lucide-react';

export default function TicketDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [replyMessage, setReplyMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  
  const [recentTickets, setRecentTickets] = useState([]);
  const [ticketInvoices, setTicketInvoices] = useState([]);

  useEffect(() => {
    fetchTicket();
  }, [id]);

  const fetchTicket = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await ticketsAPI.getTicket(id);
      let fetchedTicket = null;
      if (response.success) {
        fetchedTicket = response.ticket;
        setTicket(fetchedTicket);
      } else if (response.data) {
        fetchedTicket = response.data;
        setTicket(fetchedTicket);
      }
      
      // Fetch supplementary data once we have the ticket
      if (fetchedTicket && !silent) {
        fetchSupplementaryData(fetchedTicket);
      }
    } catch (error) {
      console.error('Error fetching ticket details:', error);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchSupplementaryData = async (t) => {
    try {
      // 1. Fetch Invoices for this specific ticket
      const invRes = await invoicesAPI.getInvoices({ ticketId: t.ticketId });
      if (invRes.success) {
        setTicketInvoices(invRes.invoices || []);
      }
      
      // 2. Fetch User's Recent Tickets
      let userRes;
      if (t.userId?._id) {
        userRes = await adminAPI.getUser(t.userId._id);
      } else if (t.discordUserId) {
        userRes = await adminAPI.getUserByDiscordId(t.discordUserId);
      }
      
      if (userRes && userRes.success && userRes.recentActivity?.tickets) {
        // Filter out the current ticket
        const otherTickets = userRes.recentActivity.tickets.filter(
          rt => rt.ticketId !== t.ticketId && rt._id !== t._id
        ).slice(0, 3);
        setRecentTickets(otherTickets);
      }
    } catch (err) {
      console.error('Error fetching supplementary data:', err);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      fetchTicket(true);
    }, 5000);
    return () => clearInterval(interval);
  }, [id]);

  const handleStatusChange = async (newStatus) => {
    setIsSaving(true);
    try {
      await ticketsAPI.updateTicketStatus(ticket._id || ticket.ticketId, newStatus);
      setTicket({...ticket, status: newStatus});
    } catch (error) {
      console.error('Error updating status:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendReply = () => {
    if (!replyMessage.trim()) return;
    alert('In a real app, this would send a reply to the user.');
    setReplyMessage('');
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold text-slate-50">Ticket Not Found</h2>
        <button onClick={() => navigate(-1)} className="mt-4 text-indigo-400 hover:underline">Go Back</button>
      </div>
    );
  }

  const getStatusStyle = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'open') return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    if (s.includes('progress')) return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
    if (s === 'resolved' || s === 'closed') return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
    return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
  };

  const formatDiscordMentions = (text) => {
    if (!text) return text;
    return text.replace(/<@!?(\d+)>/g, (match, id) => {
      if (ticket && id === ticket.assignedTo && ticket.assignedUsername) {
        return `@${ticket.assignedUsername}`;
      }
      if (ticket && id === ticket.discordUserId && ticket.discordUsername) {
        return `@${ticket.discordUsername}`;
      }
      return `@User`;
    });
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-50 tracking-tight flex items-center gap-3">
              {ticket.title || 'Support Ticket'}
              <span className={`text-xs px-2.5 py-1 rounded-full border uppercase tracking-widest font-semibold ${getStatusStyle(ticket.status)}`}>
                {ticket.status || 'Unknown'}
              </span>
            </h1>
            <div className="text-slate-400 mt-1 flex items-center gap-4 text-sm">
              <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {new Date(ticket.createdAt).toLocaleString()}</span>
              <button 
                onClick={() => navigate(`/users/${ticket.userId?._id || ticket.discordUserId}`)}
                className="flex items-center gap-1.5 hover:text-indigo-400 hover:underline transition-colors"
              >
                <User className="w-4 h-4" /> {ticket.userId?.username || ticket.discordUsername || 'User'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <select 
            value={ticket.status || 'open'}
            onChange={(e) => handleStatusChange(e.target.value)}
            disabled={isSaving}
            className="px-4 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 outline-none focus:border-indigo-500/50 transition-all cursor-pointer disabled:opacity-50"
          >
            <option value="open">Mark as Open</option>
            <option value="in-progress">Mark In Progress</option>
            <option value="resolved">Mark Resolved</option>
            <option value="closed">Close Ticket</option>
          </select>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row gap-6 min-h-0">
        {/* Ticket Chat / Activity */}
        <div className="flex-1 flex flex-col bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex items-center gap-2 text-slate-200 font-semibold">
            <MessageSquare className="w-5 h-5 text-indigo-400" />
            Ticket Conversation
          </div>
          
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Original message */}
            <div className="flex gap-4">
              <div className="w-10 h-10 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-sm uppercase border border-indigo-500/20 flex-shrink-0 mt-1">
                {(ticket.userId?.username || ticket.discordUsername || 'U')[0]}
              </div>
              <div className="flex-1">
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="font-semibold text-slate-200">{ticket.userId?.username || ticket.discordUsername || 'User'}</span>
                  <span className="text-xs text-slate-500">{new Date(ticket.createdAt).toLocaleString()}</span>
                </div>
                <div className="bg-slate-800/50 border border-slate-700/50 p-4 rounded-xl rounded-tl-none text-slate-300 text-sm whitespace-pre-wrap">
                  {formatDiscordMentions(ticket.description) || 'No description provided.'}
                </div>
              </div>
            </div>

            {/* Replies */}
            {ticket.messages && ticket.messages.map((msg, idx) => (
              <div key={idx} className={`flex gap-4 ${msg.isSystem ? 'opacity-80' : ''}`}>
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm uppercase border flex-shrink-0 mt-1 ${
                  msg.isSystem 
                    ? 'bg-slate-800 text-slate-400 border-slate-700'
                    : 'bg-indigo-500/20 text-indigo-400 border-indigo-500/20'
                }`}>
                  {(msg.authorName || 'U')[0]}
                </div>
                <div className="flex-1">
                  <div className="flex items-baseline gap-2 mb-1">
                    <span className="font-semibold text-slate-200">{msg.authorName || 'Unknown'}</span>
                    <span className="text-xs text-slate-500">{new Date(msg.timestamp).toLocaleString()}</span>
                    {msg.isSystem && <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 rounded uppercase tracking-wider">System</span>}
                  </div>
                  <div className={`border p-4 rounded-xl rounded-tl-none text-sm whitespace-pre-wrap ${
                    msg.isSystem 
                      ? 'bg-slate-900 border-slate-800 text-slate-400'
                      : 'bg-slate-800/50 border-slate-700/50 text-slate-300'
                  }`}>
                    {formatDiscordMentions(msg.content)}
                    
                    {/* Embeds */}
                    {msg.embeds && msg.embeds.length > 0 && (
                      <div className="mt-3 space-y-3">
                        {msg.embeds.map((embed, i) => (
                          <div key={i} className="pl-3 border-l-4 border-indigo-500 bg-slate-900/50 p-3 rounded-r-lg">
                            {embed.title && (
                              <h4 className="font-semibold text-slate-200 mb-1">
                                {embed.url ? <a href={embed.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{formatDiscordMentions(embed.title)}</a> : formatDiscordMentions(embed.title)}
                              </h4>
                            )}
                            {embed.description && <p className="text-slate-400 text-sm whitespace-pre-wrap">{formatDiscordMentions(embed.description)}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                    
                    {/* Attachments */}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {msg.attachments.map((att, i) => (
                          <a key={i} href={att.url} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline text-xs bg-indigo-500/10 px-2 py-1 rounded border border-indigo-500/20 inline-flex items-center gap-1">
                            {att.name || 'Attachment'}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            
            {(!ticket.messages || ticket.messages.length === 0) && (
              <div className="flex flex-col items-center justify-center py-10 opacity-50">
                <MessageSquare className="w-10 h-10 text-slate-600 mb-3" />
                <p className="text-sm text-slate-400">No replies yet.</p>
              </div>
            )}
          </div>

          <div className="p-4 bg-slate-900 border-t border-slate-800">
            <div className="flex gap-3">
              <textarea 
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                placeholder="Type your reply here..." 
                className="flex-1 px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all resize-none h-12"
                rows={1}
              />
              <button 
                onClick={handleSendReply}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center shadow-sm shadow-indigo-500/20"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Ticket Metadata */}
        <div className="w-full md:w-80 flex flex-col gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
            <h3 className="font-semibold text-slate-200 mb-4 text-sm uppercase tracking-wider">Details</h3>
            
            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-500 mb-1">Ticket ID</p>
                <p className="text-sm text-slate-300 font-mono bg-slate-950 p-2 rounded border border-slate-800 break-all">
                  {ticket.ticketId || ticket._id}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Category</p>
                <p className="text-sm text-slate-300 font-medium">
                  {ticket.category || 'General'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Assigned To</p>
                {ticket.assignedTo ? (
                  <button 
                    onClick={() => navigate(`/users/${ticket.assignedTo}`)}
                    className="text-sm text-indigo-400 hover:text-indigo-300 font-medium hover:underline flex items-center gap-1.5 transition-colors"
                  >
                    <User className="w-3.5 h-3.5" />
                    {ticket.assignedUsername || 'Staff Member'}
                  </button>
                ) : (
                  <p className="text-sm text-slate-300 font-medium">Unassigned</p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Channel ID</p>
                <p className="text-sm text-slate-300 font-mono text-xs">
                  {ticket.channelId || 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {/* Ticket Invoices */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
            <h3 className="font-semibold text-slate-200 mb-4 text-sm uppercase tracking-wider flex items-center gap-2">
              <Receipt className="w-4 h-4 text-indigo-400" />
              Related Invoices
            </h3>
            
            {ticketInvoices.length === 0 ? (
              <p className="text-sm text-slate-500">No invoices generated for this ticket.</p>
            ) : (
              <div className="space-y-3">
                {ticketInvoices.map(inv => (
                  <div 
                    key={inv._id || inv.id} 
                    onClick={() => navigate(`/invoices/${inv._id || inv.id}`)}
                    className="p-3 bg-slate-950 border border-slate-800 rounded-lg hover:border-indigo-500/30 cursor-pointer transition-colors"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-sm font-medium text-indigo-400">{inv.invoiceNumber}</span>
                      <span className="text-xs font-semibold text-slate-300">${(inv.amount || inv.total || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs text-slate-500">
                      <span className="capitalize">{inv.paymentStatus || inv.status}</span>
                      <span>{new Date(inv.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent User Tickets */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
            <h3 className="font-semibold text-slate-200 mb-4 text-sm uppercase tracking-wider flex items-center gap-2">
              <TicketIcon className="w-4 h-4 text-indigo-400" />
              User's Recent Tickets
            </h3>
            
            {recentTickets.length === 0 ? (
              <p className="text-sm text-slate-500">No other recent tickets from this user.</p>
            ) : (
              <div className="space-y-3">
                {recentTickets.map(rt => (
                  <div 
                    key={rt._id || rt.ticketId} 
                    onClick={() => navigate(`/tickets/${rt._id || rt.ticketId}`)}
                    className="p-3 bg-slate-950 border border-slate-800 rounded-lg hover:border-indigo-500/30 cursor-pointer transition-colors"
                  >
                    <p className="text-sm font-medium text-slate-300 line-clamp-1 mb-1">{rt.title || 'Support Ticket'}</p>
                    <div className="flex justify-between items-center text-xs">
                      <span className={`capitalize ${
                        rt.status === 'open' ? 'text-amber-500' : 
                        rt.status === 'closed' || rt.status === 'resolved' ? 'text-emerald-500' : 'text-indigo-400'
                      }`}>
                        {rt.status}
                      </span>
                      <span className="text-slate-500">{new Date(rt.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
