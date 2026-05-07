'use client';

import { createContext, useContext, useState } from 'react';

type MainTab = 'movies' | 'tv' | 'all-movies' | 'search';

interface MainPageState {
  activeTab: MainTab;
  scrollY: number;
}

interface MainPageStateContextValue {
  state: MainPageState;
  setState: (next: Partial<MainPageState>) => void;
}

const MainPageStateContext = createContext<MainPageStateContextValue | null>(null);

export function MainPageStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setStateInner] = useState<MainPageState>({ activeTab: 'movies', scrollY: 0 });

  const setState = (next: Partial<MainPageState>) => {
    setStateInner((prev) => ({ ...prev, ...next }));
  };

  return (
    <MainPageStateContext.Provider value={{ state, setState }}>
      {children}
    </MainPageStateContext.Provider>
  );
}

export function useMainPageState() {
  const context = useContext(MainPageStateContext);
  if (!context) {
    throw new Error('useMainPageState must be used within MainPageStateProvider');
  }
  return context;
}
