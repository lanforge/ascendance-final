// API service for AscendanceBot backend
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

// Helper function for API calls
async function apiCall(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const defaultOptions = {
    headers,
    credentials: 'include', // Include cookies for session-based auth
  };

  try {
    const response = await fetch(url, { ...defaultOptions, ...options });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `API error: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('API call failed:', error);
    throw error;
  }
}

// Auth API
export const authAPI = {
  login: (credentials) => apiCall('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),
  
  register: (userData) => apiCall('/auth/register', {
    method: 'POST',
    body: JSON.stringify(userData),
  }),
  
  logout: () => apiCall('/auth/logout', {
    method: 'POST',
  }),
  
  getCurrentUser: () => apiCall('/auth/profile'),
  
  verifyToken: () => apiCall('/auth/verify'),
};

// Tickets API
export const ticketsAPI = {
  getTickets: (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    return apiCall(`/tickets${queryParams ? `?${queryParams}` : ''}`);
  },
  
  getTicket: (id) => apiCall(`/tickets/${id}`),
  
  createTicket: (ticketData) => apiCall('/tickets', {
    method: 'POST',
    body: JSON.stringify(ticketData),
  }),
  
  updateTicketStatus: (id, status, notes = {}) => apiCall(`/tickets/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status, ...notes }),
  }),
  
  assignTicket: (id, staffId) => apiCall(`/tickets/${id}/assign`, {
    method: 'PUT',
    body: JSON.stringify({ staffId }),
  }),
  
  updateTicketCategory: (id, category) => apiCall(`/tickets/${id}/category`, {
    method: 'PUT',
    body: JSON.stringify({ category }),
  }),
  
  getTicketStats: () => apiCall('/tickets/stats/overview'),
  
  closeDiscordChannel: (id) => apiCall(`/tickets/${id}/close-discord-channel`, {
    method: 'POST',
  }),
};

// Invoices API
export const invoicesAPI = {
  getInvoices: (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    return apiCall(`/invoices${queryParams ? `?${queryParams}` : ''}`);
  },
  
  getInvoice: (id) => apiCall(`/invoices/${id}`),
  
  createInvoice: (invoiceData) => apiCall('/invoices', {
    method: 'POST',
    body: JSON.stringify(invoiceData),
  }),
  
  updateInvoice: (id, invoiceData) => apiCall(`/invoices/${id}`, {
    method: 'PUT',
    body: JSON.stringify(invoiceData),
  }),
  
  deleteInvoice: (id) => apiCall(`/invoices/${id}`, {
    method: 'DELETE',
  }),
  
  getInvoiceStats: () => apiCall('/invoices/stats/overview'),
};

// Payments API
export const paymentsAPI = {
  getPayments: (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    return apiCall(`/payments${queryParams ? `?${queryParams}` : ''}`);
  },
  
  getPayment: (id) => apiCall(`/payments/${id}`),
  
  createPayment: (paymentData) => apiCall('/payments', {
    method: 'POST',
    body: JSON.stringify(paymentData),
  }),
  
  processPayment: (id, paymentData) => apiCall(`/payments/${id}/process`, {
    method: 'POST',
    body: JSON.stringify(paymentData),
  }),
  
  getPaymentStats: () => apiCall('/payments/stats/overview'),
};

// Admin API
export const adminAPI = {
  getUsers: (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    return apiCall(`/admin/users${queryParams ? `?${queryParams}` : ''}`);
  },
  
  getUser: (id) => apiCall(`/admin/users/${id}`),
  
  getUserByDiscordId: (discordId) => apiCall(`/admin/users/discord/${discordId}`),
  
  updateUser: (id, userData) => apiCall(`/admin/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(userData),
  }),
  
  deleteUser: (id) => apiCall(`/admin/users/${id}`, {
    method: 'DELETE',
  }),
  
  getSystemStats: () => apiCall('/admin/stats'),
  
  getAuditLogs: (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    return apiCall(`/admin/audit-logs${queryParams ? `?${queryParams}` : ''}`);
  },
};

// Discord API
export const discordAPI = {
  getGuilds: () => apiCall('/discord/guilds'),
  
  getGuild: (guildId) => apiCall(`/discord/guilds/${guildId}`),

  getGuildRoles: (guildId) => apiCall(`/discord/guilds/${guildId}/roles`),
  
  updateGuildSettings: (guildId, settings) => apiCall(`/discord/guilds/${guildId}/settings`, {
    method: 'PUT',
    body: JSON.stringify(settings),
  }),
  
  syncGuildData: (guildId) => apiCall(`/discord/guilds/${guildId}/sync`, {
    method: 'POST',
  }),

  searchMembers: (query) => apiCall(`/discord/members/search?q=${encodeURIComponent(query)}`),
  
  getBotStatus: () => apiCall('/discord/status'),
};

// Ticket Categories API
export const ticketCategoriesAPI = {
  getCategories: (guildId) => apiCall(`/ticket-categories${guildId ? `?guildId=${guildId}` : ''}`),
  
  createCategory: (categoryData) => apiCall('/ticket-categories', {
    method: 'POST',
    body: JSON.stringify(categoryData),
  }),
  
  updateCategory: (id, categoryData) => apiCall(`/ticket-categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(categoryData),
  }),
  
  deleteCategory: (id) => apiCall(`/ticket-categories/${id}`, {
    method: 'DELETE',
  }),
};

// Guild Settings API
export const guildSettingsAPI = {
  getSettings: (guildId) => apiCall(`/guild-settings/${guildId}`),
  
  updateSettings: (guildId, settings) => apiCall(`/guild-settings/${guildId}`, {
    method: 'PUT',
    body: JSON.stringify(settings),
  }),
};

// Users API (alias for admin users endpoints)
export const usersAPI = {
  getUsers: (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    return apiCall(`/admin/users${queryParams ? `?${queryParams}` : ''}`);
  },
  
  getUser: (id) => apiCall(`/admin/users/${id}`),
  
  createUser: (userData) => apiCall('/admin/users', {
    method: 'POST',
    body: JSON.stringify(userData),
  }),
  
  updateUser: (id, userData) => apiCall(`/admin/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(userData),
  }),
  
  deleteUser: (id) => apiCall(`/admin/users/${id}`, {
    method: 'DELETE',
  }),

  createPayout: (id, payoutData) => apiCall(`/admin/users/${id}/payout`, {
    method: 'POST',
    body: JSON.stringify(payoutData)
  }),
};

// Health check
export const healthAPI = {
  checkHealth: () => apiCall('/health'),
};

// Export all APIs
export default {
  auth: authAPI,
  tickets: ticketsAPI,
  invoices: invoicesAPI,
  payments: paymentsAPI,
  admin: adminAPI,
  discord: discordAPI,
  ticketCategories: ticketCategoriesAPI,
  guildSettings: guildSettingsAPI,
  users: usersAPI,
  health: healthAPI,
};
