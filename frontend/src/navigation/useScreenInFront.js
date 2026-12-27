import { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';

// A pushed screen can leave the previous screen mounted. Standalone views stay in front.
export function useScreenInFront() {
  const navigation = useContext(NavigationContext);
  const [inFront, setInFront] = useState(() => navigation?.isFocused?.() ?? true);
  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    setInFront(navigation.isFocused());
    const subs = [navigation.addListener('focus', () => setInFront(true)), navigation.addListener('blur', () => setInFront(false))];
    return () => subs.forEach((off) => off());
  }, [navigation]);
  return inFront;
}
