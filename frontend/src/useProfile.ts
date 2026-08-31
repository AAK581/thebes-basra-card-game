// The signed-in player's public username, loaded from and saved to the
// chain. `displayName` is what the rest of the app should show: the
// chosen username, falling back to the Memphis name.
import { useCallback, useEffect, useState } from 'react';
import { fetchUsername, saveUsername, usernameAvailable } from './lib/profile';
import type { MemphisAuth } from './useMemphis';

export interface Profile {
  /** The chosen username, or null when none is set (or signed out). */
  username: string | null;
  loading: boolean;
  /** Claim or change the username on-chain. Throws on taken/invalid. */
  save: (username: string) => Promise<void>;
  /** username ?? memphis name ?? '' — the name to show everywhere. */
  displayName: string;
}

export function useProfile(auth: MemphisAuth): Profile {
  const memphisName = auth.session?.name ?? null;
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!memphisName) {
      setUsername(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchUsername(memphisName)
      .then((u) => {
        if (!cancelled) setUsername(u);
      })
      .catch(() => {
        /* leave the fallback name; the editor can still save */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [memphisName]);

  const save = useCallback(
    async (u: string) => {
      if (!memphisName) throw new Error('sign in first');
      // Fast pre-check so "taken" answers in a flash; the update call
      // below re-checks authoritatively.
      if (!(await usernameAvailable(memphisName, u))) {
        throw new Error('that username is already taken');
      }
      const saved = await saveUsername(memphisName, u);
      setUsername(saved);
    },
    [memphisName]
  );

  return {
    username,
    loading,
    save,
    displayName: username ?? auth.displayName,
  };
}
