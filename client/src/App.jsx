import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Products from './pages/Products.jsx';
import ImportProducts from './pages/ImportProducts.jsx';
import RecordSale from './pages/RecordSale.jsx';
import SalesHistory from './pages/SalesHistory.jsx';
import StockLevels from './pages/StockLevels.jsx';
import Reports from './pages/Reports.jsx';
import BottomNav from './components/BottomNav.jsx';

function AppRoutes() {
  const session = useAuth();

  if (session === undefined) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) return <Login />;

  return (
    <div className="flex flex-col min-h-screen max-w-md mx-auto">
      <div className="flex-1 pb-20">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/sale" element={<RecordSale />} />
          <Route path="/stock" element={<StockLevels />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/products" element={<Products />} />
          <Route path="/products/import" element={<ImportProducts />} />
          <Route path="/history" element={<SalesHistory />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <BottomNav />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
