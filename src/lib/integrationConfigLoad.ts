import { supabaseClient } from './supabase';
import { applyIntegrationConfig, parseIntegrationConfig } from './integrationConfig';

export interface HydratedIntegrationConfig {
  connections: unknown[];
  groups: unknown[];
}

/**
 * Loads the integration configuration (`./integrationConfig`) once per app
 * session, for staff: the dashboard layout hydrates it synchronously from its
 * server load (or falls back to fetching once per session), and loaders that
 * need it share the same state.
 *
 * A failure is logged and not cached, so the next navigation tries again;
 * until then the built-in rules apply, they are what the seeded catalog
 * says. Never throws: the configuration can never take a page down.
 */

let loaded = false;
let pending: Promise<void> | null = null;

function applyRows(connections: readonly unknown[], groups: readonly unknown[]): void {
  // No connection to read (none configured, or RLS shows none): the
  // built-in rules, rather than hiding nothing
  applyIntegrationConfig(
    connections.length > 0 ? parseIntegrationConfig(connections, groups) : null
  );
  loaded = true;
}

/**
 * Hydrates the integration configuration synchronously from server-loaded rows
 * so cold dashboard loads need zero browser round trips.
 */
export function hydrateIntegrationConfig(
  payload: HydratedIntegrationConfig | null | undefined
): boolean {
  if (!payload || !Array.isArray(payload.connections) || !Array.isArray(payload.groups)) {
    return false;
  }
  applyRows(payload.connections, payload.groups);
  return true;
}

export function loadIntegrationConfig(): Promise<void> {
  if (loaded) return Promise.resolve();
  pending ??= fetchIntegrationConfig().finally(() => {
    pending = null;
  });
  return pending;
}

async function fetchIntegrationConfig(): Promise<void> {
  try {
    const [connections, groups] = await Promise.all([
      supabaseClient.from('integration_connections').select('id, display_name, enabled, settings'),
      supabaseClient.from('integration_member_groups').select('name, label, hidden, role')
    ]);
    const failure = connections.error ?? groups.error;
    if (failure) {
      console.error('Error loading the integration configuration:', failure);
      return;
    }
    const rows = Array.isArray(connections.data) ? connections.data : [];
    const groupRows = Array.isArray(groups.data) ? groups.data : [];
    applyRows(rows, groupRows);
  } catch (e) {
    console.error('Error loading the integration configuration:', e);
  }
}

/** After a mapping change: the next load reads the configuration again */
export function invalidateIntegrationConfig(): void {
  loaded = false;
}
