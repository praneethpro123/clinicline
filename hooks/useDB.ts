'use client';

import { useEffect, useState } from 'react';
import { loadDB, subscribeDB } from '@/lib/store';
import type { DB } from '@/lib/types';

/**
 * Read the browser database and re-render when it changes (in this tab or
 * another tab). Returns null until the first client-side read finishes.
 */
export function useDB(): DB | null {
  const [db, setDb] = useState<DB | null>(null);

  useEffect(() => {
    const sync = () => setDb(loadDB());
    sync();
    return subscribeDB(sync);
  }, []);

  return db;
}
