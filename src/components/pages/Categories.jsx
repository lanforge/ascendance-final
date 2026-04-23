import React, { useState, useEffect } from 'react';
import { ticketCategoriesAPI } from '../../services/api';
import { 
  Search, 
  Plus, 
  MoreVertical, 
  Folders,
  Settings,
  MessageSquare,
  Shield
} from 'lucide-react';

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const response = await ticketCategoriesAPI.getCategories();
      if (response.success) {
        setCategories(response.categories || []);
      } else if (Array.isArray(response)) {
        setCategories(response);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredCategories = categories.filter(cat => {
    const searchString = `${cat.name || ''} ${cat.description || ''}`.toLowerCase();
    return searchString.includes(searchTerm.toLowerCase());
  });

  return (
    <div className="space-y-6 flex flex-col h-[calc(100vh-8rem)]">
      <div>
        <h1 className="text-3xl font-bold text-slate-50 tracking-tight">Ticket Categories</h1>
        <p className="text-slate-400 mt-1">Configure ticket routing, categories, and Discord panels.</p>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col flex-1 min-h-0 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-slate-900/50">
          <div className="relative flex-1 max-w-md w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input 
              type="text" 
              placeholder="Search categories..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 outline-none transition-all"
            />
          </div>
          <button className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20">
            <Plus className="w-4 h-4" />
            New Category
          </button>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
            </div>
          ) : filteredCategories.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center px-4">
              <div className="w-16 h-16 rounded-full bg-slate-800/50 flex items-center justify-center mb-4">
                <Folders className="w-8 h-8 text-slate-500" />
              </div>
              <h3 className="text-lg font-medium text-slate-300 mb-1">No categories found</h3>
              <p className="text-slate-500 text-sm max-w-sm">Create categories to help organize your support tickets.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
              {filteredCategories.map((category) => (
                <div key={category._id || category.id} className="bg-slate-950 border border-slate-800 hover:border-indigo-500/30 rounded-xl p-5 transition-all group relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors bg-slate-950 shadow-sm border border-slate-800">
                      <Settings className="w-4 h-4" />
                    </button>
                  </div>
                  
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                      <span className="text-xl">{category.emoji || '📁'}</span>
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-200">{category.name}</h3>
                      <p className="text-xs text-slate-500">ID: {category.categoryId || 'N/A'}</p>
                    </div>
                  </div>
                  
                  <p className="text-sm text-slate-400 mb-4 line-clamp-2 min-h-[2.5rem]">
                    {category.description || 'No description provided.'}
                  </p>
                  
                  <div className="flex items-center justify-between pt-4 border-t border-slate-800/50 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                      <span className="truncate max-w-[120px]">{category.channelId ? 'Linked' : 'Not Linked'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-slate-500" />
                      <span>{category.supportRoles?.length || 0} Roles</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
