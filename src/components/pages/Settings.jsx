import React, { useState, useEffect } from 'react';
import { Settings as SettingsIcon, Save, Key, Bell, Shield, Server, CheckSquare, Square } from 'lucide-react';
import api from '../../services/api';

export default function Settings() {
  const [activeTab, setActiveTab] = useState('general');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [guilds, setGuilds] = useState([]);
  const [selectedGuild, setSelectedGuild] = useState('');
  const [roles, setRoles] = useState([]);
  const [guildSettings, setGuildSettings] = useState({ staffRoles: [] });
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');

  const tabs = [
    { id: 'general', label: 'General', icon: SettingsIcon },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'api', label: 'API Keys', icon: Key },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'discord', label: 'Discord Bot', icon: Server },
  ];

  useEffect(() => {
    if (activeTab === 'discord') {
      fetchDiscordData();
    }
  }, [activeTab]);

  useEffect(() => {
    if (selectedGuild) {
      fetchGuildDetails(selectedGuild);
    }
  }, [selectedGuild]);

  const fetchDiscordData = async () => {
    try {
      setLoading(true);
      const res = await api.discord.getGuilds();
      if (res.success && res.guilds.length > 0) {
        setGuilds(res.guilds);
        setSelectedGuild(res.guilds[0].id);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to load Discord guilds');
    } finally {
      setLoading(false);
    }
  };

  const fetchGuildDetails = async (guildId) => {
    try {
      setLoading(true);
      const [settingsRes, rolesRes] = await Promise.all([
        api.guildSettings.getSettings(guildId),
        api.discord.getGuildRoles(guildId)
      ]);
      setGuildSettings(settingsRes || { staffRoles: [] });
      if (rolesRes && rolesRes.roles) {
        setRoles(rolesRes.roles);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to load guild details');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleToggle = (roleId) => {
    setGuildSettings(prev => {
      const staffRoles = prev.staffRoles || [];
      if (staffRoles.includes(roleId)) {
        return { ...prev, staffRoles: staffRoles.filter(id => id !== roleId) };
      } else {
        return { ...prev, staffRoles: [...staffRoles, roleId] };
      }
    });
  };

  const saveDiscordSettings = async () => {
    if (!selectedGuild) return;
    try {
      setSaving(true);
      setError(null);
      setSuccessMsg('');
      await api.guildSettings.updateSettings(selectedGuild, {
        staffRoles: guildSettings.staffRoles
      });
      setSuccessMsg('Discord settings saved successfully');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      console.error(err);
      setError('Failed to save Discord settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold text-slate-50 tracking-tight">System Settings</h1>
        <p className="text-slate-400 mt-1">Configure global application preferences and integrations.</p>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/50 rounded-lg text-red-500">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-green-500/10 border border-green-500/50 rounded-lg text-green-500">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="space-y-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id 
                  ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        <div className="md:col-span-3 space-y-6">
          {activeTab === 'general' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-800 bg-slate-900/50">
                <h2 className="font-semibold text-slate-200">General Information</h2>
                <p className="text-xs text-slate-500 mt-0.5">Basic settings for your portal.</p>
              </div>
              
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1.5">Company Name</label>
                  <input 
                    type="text" 
                    defaultValue="Ascendance"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 outline-none transition-all"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1.5">Support Email</label>
                  <input 
                    type="email" 
                    defaultValue="support@ascendance.com"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 outline-none transition-all"
                  />
                </div>
                
                <div className="pt-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <div className="relative">
                      <input type="checkbox" className="sr-only peer" defaultChecked />
                      <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500"></div>
                    </div>
                    <div>
                      <span className="text-sm font-medium text-slate-200">Maintenance Mode</span>
                      <p className="text-xs text-slate-500">Disable access for non-admin users</p>
                    </div>
                  </label>
                </div>
              </div>
              
              <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex justify-end">
                <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20">
                  <Save className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </div>
          )}

          {activeTab === 'discord' && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-800 bg-slate-900/50">
                <h2 className="font-semibold text-slate-200">Discord Bot Settings</h2>
                <p className="text-xs text-slate-500 mt-0.5">Configure bot permissions and integrations.</p>
              </div>
              
              <div className="p-6 space-y-6">
                {loading && !guilds.length ? (
                  <div className="text-slate-400">Loading Discord data...</div>
                ) : guilds.length === 0 ? (
                  <div className="text-slate-400">No Discord guilds found. Ensure the bot is connected.</div>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1.5">Select Server</label>
                      <select 
                        value={selectedGuild}
                        onChange={(e) => setSelectedGuild(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 outline-none transition-all"
                      >
                        {guilds.map(g => (
                          <option key={g.id} value={g.id}>{g.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-3 border-t border-slate-800 pt-6">
                      <div>
                        <h3 className="text-sm font-medium text-slate-200">Staff Roles</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Select roles that can see and manage tickets.</p>
                      </div>
                      
                      {loading ? (
                        <div className="text-sm text-slate-400">Loading roles...</div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                          {roles.filter(r => r.name !== '@everyone').map(role => {
                            const isSelected = guildSettings.staffRoles?.includes(role.id);
                            return (
                              <button
                                key={role.id}
                                onClick={() => handleRoleToggle(role.id)}
                                className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-colors ${
                                  isSelected 
                                    ? 'bg-indigo-500/10 border-indigo-500/50 text-indigo-100' 
                                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                                }`}
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-5 h-5 text-indigo-400 flex-shrink-0" />
                                ) : (
                                  <Square className="w-5 h-5 text-slate-500 flex-shrink-0" />
                                )}
                                <div className="flex items-center gap-2 truncate">
                                  <div 
                                    className="w-3 h-3 rounded-full flex-shrink-0" 
                                    style={{ backgroundColor: role.color !== '#000000' ? role.color : '#99aab5' }}
                                  />
                                  <span className="truncate">{role.name}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
              
              <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex justify-end">
                <button 
                  onClick={saveDiscordSettings}
                  disabled={saving || !selectedGuild}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-sm shadow-indigo-500/20"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </div>
          )}

          {/* Placeholders for other tabs */}
          {['security', 'api', 'notifications'].includes(activeTab) && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-800 mb-4">
                <SettingsIcon className="w-6 h-6 text-slate-400" />
              </div>
              <h2 className="text-lg font-medium text-slate-200">Coming Soon</h2>
              <p className="text-slate-500 mt-1">This settings section is currently under development.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
