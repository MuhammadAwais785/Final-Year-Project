import { createContext, useContext } from 'react';

export const SpeechCheckContext = createContext(null);
export const useSpeechCheck = () => useContext(SpeechCheckContext);
