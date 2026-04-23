import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CircularProgress } from '@mui/material'; // Will remove MUI entirely if we don't need it, but auth context might use it internally. Wait, the prompt says scrap everything. I'll stick to basic tailwind loader.

import Layout from './components/layout/Layout';
import Dashboard from './components/pages/Dashboard';
import Tickets from './components/pages/Tickets';
import Invoices from './components/pages/Invoices';
import Customers from './components/pages/Customers';
import Staff from './components/pages/Staff';
import Categories from './components/pages/Categories';
import Settings from './components/pages/Settings';
import InvoiceCheckout from './components/pages/InvoiceCheckout';
import TicketDetails from './components/pages/TicketDetails';
import InvoiceDetails from './components/pages/InvoiceDetails';
import UserDetails from './components/pages/UserDetails';
import Login from './components/pages/Login';

const ProtectedRoute = ({ children, requireAdmin = false }) => {
  const { loading, isAuthenticated, user } = useAuth();
  
  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }
  
  if (!isAuthenticated) return <Navigate to="/login" />;

  // Enforce admin routing rules
  if (requireAdmin && user && user.role !== 'admin') {
    return <Navigate to="/" />;
  }
  
  return children;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/invoice-checkout" element={<InvoiceCheckout />} />
          
          {/* Protected admin routes */}
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="tickets" element={<ProtectedRoute><Tickets /></ProtectedRoute>} />
            <Route path="tickets/:id" element={<ProtectedRoute><TicketDetails /></ProtectedRoute>} />
            <Route path="invoices" element={<ProtectedRoute><Invoices /></ProtectedRoute>} />
            <Route path="invoices/:id" element={<ProtectedRoute><InvoiceDetails /></ProtectedRoute>} />
            <Route path="customers" element={<ProtectedRoute><Customers /></ProtectedRoute>} />
            <Route path="staff" element={<ProtectedRoute requireAdmin={true}><Staff /></ProtectedRoute>} />
            <Route path="users/:id" element={<ProtectedRoute><UserDetails /></ProtectedRoute>} />
            <Route path="categories" element={<ProtectedRoute requireAdmin={true}><Categories /></ProtectedRoute>} />
            <Route path="settings" element={<ProtectedRoute requireAdmin={true}><Settings /></ProtectedRoute>} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
