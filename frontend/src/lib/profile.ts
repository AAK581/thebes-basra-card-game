// Username profile client — a signed-in player's public name, stored
// on-chain keyed by their Memphis identity.
import { call, encodeTexts, query } from '../thebes';

export const MIN_USERNAME = 3;
export const MAX_USERNAME = 24;

export async function fetchUsername(memphisName: string): Promise<string | null> {
  const u = String(await query('get_username', encodeTexts(memphisName)));
  return u === '' ? null : u;
}

/// Instant availability probe (a query — no consensus wait). The
/// authoritative check still happens on save.
export async function usernameAvailable(memphisName: string, username: string): Promise<boolean> {
  const r = String(await query('username_available', encodeTexts(memphisName, username.trim())));
  return r === 'yes';
}

/// Claim or change the username; resolves to the saved name.
export async function saveUsername(memphisName: string, username: string): Promise<string> {
  const trimmed = username.trim();
  if (trimmed.length < MIN_USERNAME || trimmed.length > MAX_USERNAME) {
    throw new Error(`username must be ${MIN_USERNAME}-${MAX_USERNAME} characters`);
  }
  return String(await call('set_username', encodeTexts(memphisName, trimmed)));
}
