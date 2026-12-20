import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';

export type PendingNavigationHandler = (proceed: () => void) => void;

interface NavigationGuardContextValue {
  setGuard: (handler: PendingNavigationHandler | null) => void;
  requestNavigation: (action: () => void) => void;
}

const defaultContextValue: NavigationGuardContextValue = {
  setGuard: () => {},
  requestNavigation: (action) => action(),
};

const NavigationGuardContext = createContext<NavigationGuardContextValue>(defaultContextValue);

export function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const guardRef = useRef<PendingNavigationHandler | null>(null);

  const setGuard = useCallback((handler: PendingNavigationHandler | null) => {
    guardRef.current = handler;
  }, []);

  const requestNavigation = useCallback((action: () => void) => {
    if (guardRef.current) {
      guardRef.current(action);
      return;
    }
    action();
  }, []);

  const value = useMemo(
    () => ({ setGuard, requestNavigation }),
    [setGuard, requestNavigation],
  );

  return (
    <NavigationGuardContext.Provider value={value}>
      {children}
    </NavigationGuardContext.Provider>
  );
}

export function useNavigationGuard() {
  return useContext(NavigationGuardContext);
}
