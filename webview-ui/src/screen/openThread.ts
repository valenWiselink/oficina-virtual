import { createContext } from 'react';

/** The agent whose terminal or chat is open beside the threads: its row stands out. */
export const OpenThread = createContext<number | null>(null);
