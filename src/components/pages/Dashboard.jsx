import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { ticketsAPI } from '../../services/api';
import { Link } from 'react-router-dom';
import { 
  DollarSign, 
  Users, 
  AlertCircle, 
  CheckCircle2, 
  TrendingUp
} from 'lucide-react';

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    revenue: '$0',
    users: '0',
    openTickets: '0',
    satisfaction: '0%',
    openTicketsRatio: '0%',
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const response = await ticketsAPI.getTickets({ limit: 50, page: 1 });
      
      if (response.success) {
        const tickets = response.tickets || [];
        const total = tickets.length;
        const open = tickets.filter(t => t.status === 'open').length;
        const resolved = tickets.filter(t => t.status === 'resolved' || t.status === 'Resolved').length;
        
        setStats({
          revenue: '$24,580', // Mock data from original
          users: '1,842', // Mock data from original
          openTickets: open.toString(),
          openTicketsRatio: total > 0 ? `${Math.round((open / total) * 100)}% of total` : '0%',
          satisfaction: total > 0 ? `${Math.round((resolved / total) * 100)}%` : '0%',
        });
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    { title: 'Total Revenue', value: stats.revenue, change: '+12.5%', icon: DollarSign, color: 'text-indigo-400', bgColor: 'bg-indigo-500/10' },
    { title: 'Active Users', value: stats.users, change: '+8.2%', icon: Users, color: 'text-emerald-400', bgColor: 'bg-emerald-500/10' },
    { title: 'Open Tickets', value: stats.openTickets, change: stats.openTicketsRatio, icon: AlertCircle, color: 'text-amber-400', bgColor: 'bg-amber-500/10' },
    { title: 'Satisfaction', value: stats.satisfaction, change: '+2.7%', icon: CheckCircle2, color: 'text-purple-400', bgColor: 'bg-purple-500/10' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-50 tracking-tight">Overview</h1>
        <p className="text-slate-400 mt-1">Welcome back, <span className="font-semibold text-slate-200">{user?.username || 'Admin'}</span>. Here is your system summary.</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {statCards.map((card, i) => {
            const Icon = card.icon;
            const isPositive = card.change.startsWith('+');
            return (
              <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-6 transition-all hover:translate-y-[-2px] hover:shadow-lg hover:shadow-indigo-500/5">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-sm font-medium text-slate-400 mb-1">{card.title}</p>
                    <h3 className="text-2xl font-bold text-slate-50">{card.value}</h3>
                  </div>
                  <div className={`p-2.5 rounded-lg ${card.bgColor}`}>
                    <Icon className={`w-6 h-6 ${card.color}`} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <TrendingUp className={`w-4 h-4 ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`} />
                  <span className={`text-sm font-semibold ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {card.change}
                  </span>
                  <span className="text-sm text-slate-500">vs last month</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
