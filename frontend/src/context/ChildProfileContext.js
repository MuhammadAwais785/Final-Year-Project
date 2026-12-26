import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

export const ChildProfileContext = createContext(null);

export function ChildProfileProvider({ children }) {
  const { profiles } = useAuth();
  const [selectedId, setSelectedId] = useState(null);
  // The account's current list owns profile data. A rename, language change or
  // removal takes effect everywhere without keeping stale copies of a child.
  const child = profiles.find((profile) => profile._id === selectedId) ?? profiles[0] ?? null;
  const setChild = useCallback((profile) => setSelectedId(profile?._id ?? null), []);
  const clearChildren = useCallback(() => setSelectedId(null), []);
  const value = useMemo(() => ({
    child, setChild, childrenList: profiles, addOrSelectChild: setChild, clearChildren,
  }), [child, profiles, setChild, clearChildren]);

  return <ChildProfileContext.Provider value={value}>{children}</ChildProfileContext.Provider>;
}

export const useChildProfile = () => useContext(ChildProfileContext);
