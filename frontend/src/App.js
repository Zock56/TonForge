import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { TonConnectUIProvider } from '@tonconnect/ui-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/Layout';
import Onboarding from './components/Onboarding';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import Shop from './pages/Shop';
import Construction from './pages/Construction';
import Fusion from './pages/Fusion';
import '@/index.css';

const manifestUrl = process.env.REACT_APP_TON_MANIFEST_URL || 
  'https://yourdomain.com/tonconnect-manifest.json';

function AppContent() {
  const { user, loading } = useAuth();
  const [showOnboarding, setShowOnboarding] = React.useState(false);

  useEffect(() => {
    if (!loading && user) {
      setShowOnboarding(!user.has_completed_onboarding);
    }
  }, [user, loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="font-heading text-xl text-primary uppercase tracking-wider">Loading...</p>
        </div>
      </div>
    );
  }

  if (showOnboarding) {
    return <Onboarding onComplete={() => setShowOnboarding(false)} />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/construct" replace />} />
        <Route path="/dashboard" element={<Navigate to="/construct" replace />} />
        <Route path="/construct" element={<Construction />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/fusion" element={<Fusion />} />
        <Route path="/shop" element={<Shop />} />
      </Routes>
    </Layout>
  );
}

function App() {
  return (
    <TonConnectUIProvider manifestUrl={manifestUrl}>
      <BrowserRouter>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </BrowserRouter>
    </TonConnectUIProvider>
  );
}

export default App;
