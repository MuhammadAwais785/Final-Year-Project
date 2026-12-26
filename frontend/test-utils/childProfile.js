import React, { useState } from 'react';
import { ChildProfileContext } from '../src/context/ChildProfileContext';

export { useChildProfile } from '../src/context/ChildProfileContext';

// Isolated screens supply their own child without mounting an entire signed-in
// account. Navigation and account integration tests use the app's real provider.
export function ChildProfileProvider({ children }) {
  const [child, setChild] = useState(null);
  const value = {
    child, setChild, addOrSelectChild: setChild,
    childrenList: child ? [child] : [], clearChildren: () => setChild(null),
  };
  return <ChildProfileContext.Provider value={value}>{children}</ChildProfileContext.Provider>;
}
