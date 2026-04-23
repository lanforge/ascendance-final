import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { ArrowLeft, User, Mail, ShieldAlert, Calendar, Save, Trash2, Ban, ShieldCheck } from 'lucide-react';

export default function UserDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchUser();
  }, [id]);

  const fetchUser = async () => {
    setLoading(true);
    try {
      let response;
      // If it's a 24 character hex string, it's a MongoDB _id
      if (id.match(/^[0-9a-fA-F]{24}$/)) {
        response = await adminAPI.getUser(id);
      } else {
        // Otherwise, it's likely a Discord ID
        response = await adminAPI.getUserByDiscordId(id);
      }
      
      if (response.success) {
        setUser(response.user);
      } else if (response.data) {
        setUser(response.data);
      }
    } catch (error) {
      console.error('Error fetching user details:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await adminAPI.updateUser(id, { 
        role: user.role,
        isBanned: user.isBanned 
      });
      // Optionally show success toast
    } catch (error) {
      console.error('Error updating user:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to completely delete this user?')) {
      try {
        await adminAPI.deleteUser(id);
        navigate(-1);
      } catch (error) {
        console.error('Error deleting user:', error);
      }
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold text-slate-50">User Not Found</h2>
        <button onClick={() => navigate(-1)} className="mt-4 text-indigo-400 hover:underline">Go Back</button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-4">
        <button 
          onClick={() => navigate(-1)}
          className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-slate-50 tracking-tight flex items-center gap-3">
            User Details
            {user.isBanned && <span className="text-xs bg-rose-500/10 text-rose-500 px-2 py-1 rounded-full border border-rose-500/20 uppercase tracking-widest font-semibold">Banned</span>}
          </h1>
          <p className="text-slate-400 mt-1">Manage user profile, roles, and status.</p>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="p-6 md:p-8 flex flex-col md:flex-row gap-8 items-start">
          <div className="flex flex-col items-center gap-4">
            <div className="w-32 h-32 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 text-5xl font-bold uppercase shadow-lg shadow-indigo-500/5">
              {user.username?.[0] || '?'}
            </div>
            <div className="text-center">
              <h2 className="text-xl font-bold text-slate-50">{user.username}</h2>
              <p className="text-sm text-slate-400 capitalize">{user.role || 'User'}</p>
            </div>
          </div>

          <div className="flex-1 w-full space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  <User className="w-4 h-4" /> Username
                </label>
                <div className="text-slate-200 font-medium bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  {user.username}
                </div>
              </div>
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  <Mail className="w-4 h-4" /> Email Address
                </label>
                <div className="text-slate-200 font-medium bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  {user.email || 'No email provided'}
                </div>
              </div>
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  <ShieldAlert className="w-4 h-4" /> Discord ID
                </label>
                <div className="text-slate-200 font-medium bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  {user.discordId || 'Not linked'}
                </div>
              </div>
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  <Calendar className="w-4 h-4" /> Joined Date
                </label>
                <div className="text-slate-200 font-medium bg-slate-950 border border-slate-800 p-3 rounded-lg">
                  {new Date(user.createdAt || Date.now()).toLocaleDateString()}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-800 pt-6 mt-6">
              <h3 className="text-lg font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-400" />
                Administrative Controls
              </h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">User Role</label>
                  <select 
                    value={user.role || 'user'}
                    onChange={(e) => setUser({...user, role: e.target.value})}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
                  >
                    <option value="user">Customer</option>
                    <option value="staff">Staff</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>

                <div className="flex items-center pt-8">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <div className="relative">
                      <input 
                        type="checkbox" 
                        className="sr-only peer" 
                        checked={user.isBanned || false} 
                        onChange={(e) => setUser({...user, isBanned: e.target.checked})}
                      />
                      <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-500"></div>
                    </div>
                    <div>
                      <span className={`text-sm font-medium ${user.isBanned ? 'text-rose-500' : 'text-slate-200'}`}>Account Banned</span>
                      <p className="text-xs text-slate-500">Prevent user from accessing the system</p>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex flex-wrap items-center justify-between gap-4">
          <button 
            onClick={handleDelete}
            className="px-4 py-2 bg-slate-950 hover:bg-rose-500/10 text-rose-500 border border-slate-800 hover:border-rose-500/30 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            Delete User
          </button>
          
          <div className="flex gap-3">
            <button 
              onClick={() => navigate(-1)}
              className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg text-sm font-medium transition-colors"
            >
              Cancel
            </button>
            <button 
              onClick={handleSave}
              disabled={isSaving}
              className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20 disabled:opacity-70"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
