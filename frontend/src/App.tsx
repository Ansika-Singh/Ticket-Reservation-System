import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AppProvider } from './context/AppContext';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { EventSeatMapPage } from './pages/EventSeatMapPage';
import { HomePage } from './pages/HomePage';
import { MyBookingsPage } from './pages/MyBookingsPage';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-display text-3xl font-bold uppercase text-white">
            Something Went Wrong
          </h1>
          <p className="mt-2 text-sm text-zinc-400 max-w-md">
            An unexpected display error occurred. Reload to return cleanly to BookHub.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.assign('/');
            }}
            className="mt-6 rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors"
          >
            Reload BookHub
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const ScrollManager: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const targetId = hash.replace(/^#/, '');
      const timer = window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
};

const AnimatedRoutes: React.FC = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      >
        <Routes location={location}>
          <Route path="/" element={<HomePage />} />
          <Route path="/event/:id" element={<EventSeatMapPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route
            path="/booking-confirmation/:bookingId"
            element={<BookingConfirmationPage />}
          />
          <Route path="/my-bookings" element={<MyBookingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <ScrollManager />
        <div className="min-h-screen flex flex-col bg-[#0D0D0F] text-[#F4F4F6]">
          <Navbar />
          <main className="flex-1">
            <AppErrorBoundary>
              <AnimatedRoutes />
            </AppErrorBoundary>
          </main>
          <Footer />
          <ToastContainer />
        </div>
      </AppProvider>
    </BrowserRouter>
  );
}
