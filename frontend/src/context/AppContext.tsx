import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiMode, getSavedApiMode, saveApiMode } from '../environments/environment';
import { registerAuthTokenProvider } from '../interceptors/authHttpClient';
import { ActiveSeatLock, DemoUser } from '../models/ticket.models';
import { BookingService } from '../services/bookingService';

export const DEMO_USERS: DemoUser[] = [
  {
    id: 'user-sven-01',
    name: 'Sven (User 1)',
    shortLabel: 'Sven · U1',
    email: 'sven@bookhub.demo',
    roleLabel: 'Co-Lead Demo Account',
    mockToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.bookhub_demo_token_sven_user_1',
  },
  {
    id: 'user-demo-02',
    name: 'Demo User 2',
    shortLabel: 'Demo · U2',
    email: 'user2@bookhub.demo',
    roleLabel: 'Conflict Test Account',
    mockToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.bookhub_demo_token_user_2',
  },
];

const USER_STORAGE_KEY = 'bookhub_active_user_v1';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'warning' | 'error' | 'success';
}

interface AppContextValue {
  apiMode: ApiMode;
  setApiMode: (mode: ApiMode) => void;
  currentUser: DemoUser;
  switchUser: (userId: string) => void;
  activeLock: ActiveSeatLock | null;
  refreshActiveLock: () => void;
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  seatMapVersion: number;
  bumpSeatMapVersion: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function getInitialUser(): DemoUser {
  try {
    const savedId = localStorage.getItem(USER_STORAGE_KEY);
    const found = DEMO_USERS.find((u) => u.id === savedId);
    if (found) return found;
  } catch {
    // Ignore storage read error
  }
  return DEMO_USERS[0];
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [apiMode, setApiModeState] = useState<ApiMode>(() => getSavedApiMode());
  const [currentUser, setCurrentUser] = useState<DemoUser>(() => getInitialUser());
  const [activeLock, setActiveLock] = useState<ActiveSeatLock | null>(() =>
    BookingService.getActiveCheckoutLock(getInitialUser().id)
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [seatMapVersion, setSeatMapVersion] = useState(0);

  // Sync Bearer token interceptor whenever active user changes
  useEffect(() => {
    registerAuthTokenProvider(() => currentUser.mockToken);
  }, [currentUser]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const setApiMode = useCallback(
    (mode: ApiMode) => {
      saveApiMode(mode);
      setApiModeState(mode);
      const label =
        mode === 'MOCK'
          ? 'Mock Mode (Local Catalog)'
          : mode === 'LOCAL_SEARCH'
          ? 'Live Local Search (:8081)'
          : 'Cloud API Gateway';
      pushToast(`Switched backend mode to ${label}`, 'info');
    },
    [pushToast]
  );

  const refreshActiveLock = useCallback(() => {
    setActiveLock(BookingService.getActiveCheckoutLock(currentUser.id));
  }, [currentUser.id]);

  const bumpSeatMapVersion = useCallback(() => {
    setSeatMapVersion((v) => v + 1);
  }, []);

  const switchUser = useCallback(
    (userId: string) => {
      const next = DEMO_USERS.find((u) => u.id === userId);
      if (!next || next.id === currentUser.id) return;
      setCurrentUser(next);
      try {
        localStorage.setItem(USER_STORAGE_KEY, next.id);
      } catch {
        // Ignore storage write error
      }
      setActiveLock(BookingService.getActiveCheckoutLock(next.id));
      setSeatMapVersion((v) => v + 1);
      pushToast(`Switched active session to ${next.name}`, 'info');
    },
    [currentUser.id, pushToast]
  );

  useEffect(() => {
    refreshActiveLock();
  }, [currentUser.id, refreshActiveLock]);

  return (
    <AppContext.Provider
      value={{
        apiMode,
        setApiMode,
        currentUser,
        switchUser,
        activeLock,
        refreshActiveLock,
        toasts,
        pushToast,
        dismissToast,
        seatMapVersion,
        bumpSeatMapVersion,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
