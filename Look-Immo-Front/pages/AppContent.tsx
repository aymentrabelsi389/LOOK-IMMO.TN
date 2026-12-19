import React, { useEffect } from 'react';
import { useLocation, Routes, Route, Navigate } from 'react-router-dom';

import LuxuryLoader from '@/components/ui/LuxuryLoader';
import { Suspense, lazy } from 'react';

// Context Hooks
import { useUI } from '@/context/UIContext';
import { useAuthStore } from '@/stores/useAuthStore';
import { useData } from '@/context/DataContext';
import { useAdmin } from '@/features/admin/hooks/useAdmin';
import { useMetaPixel } from '@/utils/metaPixel';

// Layout Components
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import SocialSidebar from '@/components/layout/SocialSidebar';
import ToastContainer from '@/components/ui/ToastContainer';
import AuthRequiredModal from '@/components/ui/AuthRequiredModal';
import { PrivacyModal, TermsModal } from '@/components/ui/LegalModals';
import MobileBottomNavigation from '@/features/admin/components/MobileBottomNavigation';
import ClientMobileBottomNavigation from '@/components/layout/ClientMobileBottomNavigation';

// Page Components (Lazy Loaded)
const HomePage = lazy(() => import('./HomePage'));
const ListingsPage = lazy(() => import('./ListingsPage'));
const PropertyDetailsPage = lazy(() => import('./PropertyDetailsPage'));
const DashboardPage = lazy(() => import('./DashboardPage'));
const AdminPanel = lazy(() => import('./AdminPanel'));
const AuthPage = lazy(() => import('./AuthPage'));
const ContactPage = lazy(() => import('./ContactPage'));
const BlogPage = lazy(() => import('./BlogPage'));
const BlogPostPage = lazy(() => import('./BlogPostPage'));
const ForgotPasswordPage = lazy(() => import('./ForgotPasswordPage'));



// --- Reusable ScrollToTop Component ---
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
  }, [pathname]);
  return null;
};

// --- Main App Routing Shell ---
const AppContent = () => {


  const {
    handleNavigate,
    handleSearch,
    filters,
    authMode,
    showAuthModal, setShowAuthModal,
    authModalReason,
    showTermsModal, setShowTermsModal,
    showPrivacyModal, setShowPrivacyModal,
  } = useUI();

  const location = useLocation();
  const { isAdminOrAgent } = useAdmin();
  const { user, handleLogout, isSessionLoading } = useAuthStore();
  const { siteSettings, isLoading, appointments } = useData();

  // Automatic Meta Pixel tracking on all pages and route changes
  useMetaPixel(siteSettings?.metaPixelId);

  const isAdminView = location.pathname.startsWith('/admin') && isAdminOrAgent;
  const isPropertyPage = location.pathname.startsWith('/property');

  if (isSessionLoading || !siteSettings || isLoading) {
    return <LuxuryLoader message={isSessionLoading ? 'Vérification de la session...' : !siteSettings ? 'Initialisation de la plateforme...' : 'Chargement des propriétés...'} />;
  }

  const getPageKey = (pathname: string): string => {
    if (pathname === '/') return 'home';
    if (pathname.startsWith('/listings')) return 'listings';
    if (pathname.startsWith('/blog')) return 'blog';
    if (pathname.startsWith('/contact')) return 'contact';
    if (pathname.startsWith('/dashboard')) return 'dashboard';
    return '';
  };
  const currentPage = getPageKey(location.pathname);

  return (
    <div className="flex flex-col min-h-screen bg-brand-light text-brand-dark font-sans selection:bg-brand-teal selection:text-white w-full">
      <ScrollToTop />

      {!isAdminView && (
        <Navbar
          onNavigate={handleNavigate}
          user={user}
          onLogout={handleLogout}
          currentPage={currentPage}
          onSearch={handleSearch}
          filters={filters}
          appointments={appointments}
        />
      )}

      <main className={`flex-1 flex flex-col ${!isAdminView ? 'pt-20' : ''} overflow-x-hidden pb-20 lg:pb-0`}>
        {/* The loader is a fixed overlay and takes no space, so without the
            spacer <main> collapses and the footer renders right under the
            navbar, then jumps down when the page arrives (CLS ~0.8). */}
        <Suspense fallback={<><LuxuryLoader message="Chargement de la page..." /><div className="min-h-screen" aria-hidden="true" /></>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/listings" element={<ListingsPage />} />
            <Route path="/property/:id" element={<PropertyDetailsPage />} />
            <Route path="/property" element={<PropertyDetailsPage />} />
            <Route path="/dashboard" element={user ? <DashboardPage /> : <Navigate to="/auth" replace />} />
            <Route path="/admin/*" element={isAdminOrAgent ? <AdminPanel /> : <Navigate to="/" replace />} />
            <Route path="/auth" element={<AuthPage initialMode={authMode} />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/blog" element={<BlogPage />} />
            <Route path="/blog-post/:id" element={<BlogPostPage />} />
            <Route path="/blog-post" element={<BlogPostPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {!isAdminView && <Footer onNavigate={handleNavigate} settings={siteSettings!} onSearch={handleSearch} onOpenTerms={() => setShowTermsModal(true)} onOpenPrivacy={() => setShowPrivacyModal(true)} />}
      {!isAdminView && <SocialSidebar settings={siteSettings!} hideOnMobile={isPropertyPage} />}

      <ToastContainer />

      <AuthRequiredModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onLogin={() => { setShowAuthModal(false); handleNavigate('auth'); }}
        onSignup={() => { setShowAuthModal(false); handleNavigate('auth'); }}
        message={
          authModalReason === 'favorites'
            ? 'Veuillez créer un compte ou vous connecter pour ajouter cette propriété à votre liste de favoris.'
            : 'Veuillez vous connecter pour prendre un rendez-vous.'
        }
      />
      <PrivacyModal isOpen={showPrivacyModal} onClose={() => setShowPrivacyModal(false)} />
      <TermsModal isOpen={showTermsModal} onClose={() => setShowTermsModal(false)} />
      {isAdminOrAgent ? (
        <MobileBottomNavigation />
      ) : (
        !isPropertyPage && <ClientMobileBottomNavigation />
      )}
    </div>
  );
};

export default AppContent;
