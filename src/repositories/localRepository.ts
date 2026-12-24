import AsyncStorage from '@react-native-async-storage/async-storage';
import { IVegeprepRepository, PersistedAppState, SyncProvider } from './types';

const STORAGE_KEY = 'vegeprep_state_v1';

export class LocalAsyncStorageRepository implements IVegeprepRepository {
  readonly provider: SyncProvider = 'local';

  async loadState(): Promise<PersistedAppState | null> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as PersistedAppState;
    } catch {
      return null;
    }
  }

  async saveState(state: PersistedAppState): Promise<void> {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Gracefully tolerate storage quota errors
    }
  }

  async clearState(): Promise<void> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

/**
 * Modular Firebase Firestore sync adapter backed by local AsyncStorage cache.
 * Activates automatically when EXPO_PUBLIC_SYNC_PROVIDER=firebase and project env vars are present.
 */
export class FirebaseSyncRepository implements IVegeprepRepository {
  readonly provider: SyncProvider = 'firebase';
  private readonly local = new LocalAsyncStorageRepository();
  private readonly projectId: string;
  private readonly apiKey: string;
  private readonly docId: string;

  constructor(projectId: string, apiKey: string, docId = 'default-household') {
    this.projectId = projectId;
    this.apiKey = apiKey;
    this.docId = docId;
  }

  private get endpoint(): string {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      this.projectId
    )}/databases/(default)/documents/vegeprep_snapshots/${encodeURIComponent(
      this.docId
    )}?key=${encodeURIComponent(this.apiKey)}`;
  }

  async loadState(): Promise<PersistedAppState | null> {
    const localState = await this.local.loadState();
    try {
      const resp = await fetch(this.endpoint);
      if (!resp.ok) return localState;
      const doc = (await resp.json()) as {
        fields?: { payload?: { stringValue?: string } };
      };
      const raw = doc.fields?.payload?.stringValue;
      if (!raw) return localState;
      const remote = JSON.parse(raw) as PersistedAppState;
      await this.local.saveState(remote);
      return remote;
    } catch {
      return localState;
    }
  }

  async saveState(state: PersistedAppState): Promise<void> {
    await this.local.saveState(state);
    try {
      await fetch(this.endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            payload: { stringValue: JSON.stringify(state) },
            updatedAt: { timestampValue: new Date().toISOString() },
          },
        }),
      });
    } catch {
      // Offline-first: local cache remains authoritative until reconnected
    }
  }

  async clearState(): Promise<void> {
    await this.local.clearState();
  }
}

/**
 * Modular Supabase sync adapter backed by local AsyncStorage cache.
 * Activates automatically when EXPO_PUBLIC_SYNC_PROVIDER=supabase and Supabase env vars are present.
 */
export class SupabaseSyncRepository implements IVegeprepRepository {
  readonly provider: SyncProvider = 'supabase';
  private readonly local = new LocalAsyncStorageRepository();
  private readonly url: string;
  private readonly anonKey: string;
  private readonly householdId: string;

  constructor(url: string, anonKey: string, householdId = 'default-household') {
    this.url = url.replace(/\/$/, '');
    this.anonKey = anonKey;
    this.householdId = householdId;
  }

  private get headers(): Record<string, string> {
    return {
      apikey: this.anonKey,
      Authorization: `Bearer ${this.anonKey}`,
      'Content-Type': 'application/json',
    };
  }

  async loadState(): Promise<PersistedAppState | null> {
    const localState = await this.local.loadState();
    try {
      const resp = await fetch(
        `${this.url}/rest/v1/vegeprep_snapshots?id=eq.${encodeURIComponent(this.householdId)}&select=payload`,
        { headers: this.headers }
      );
      if (!resp.ok) return localState;
      const rows = (await resp.json()) as Array<{ payload?: PersistedAppState }>;
      const remote = rows[0]?.payload;
      if (!remote) return localState;
      await this.local.saveState(remote);
      return remote;
    } catch {
      return localState;
    }
  }

  async saveState(state: PersistedAppState): Promise<void> {
    await this.local.saveState(state);
    try {
      await fetch(`${this.url}/rest/v1/vegeprep_snapshots`, {
        method: 'POST',
        headers: { ...this.headers, Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({
          id: this.householdId,
          payload: state,
          updated_at: new Date().toISOString(),
        }),
      });
    } catch {
      // Offline-first fallback
    }
  }

  async clearState(): Promise<void> {
    await this.local.clearState();
  }
}

export function createVegeprepRepository(): IVegeprepRepository {
  const provider = (process.env.EXPO_PUBLIC_SYNC_PROVIDER ?? 'local').toLowerCase();

  if (
    provider === 'firebase' &&
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID &&
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY
  ) {
    return new FirebaseSyncRepository(
      process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      process.env.EXPO_PUBLIC_FIREBASE_API_KEY
    );
  }

  if (
    provider === 'supabase' &&
    process.env.EXPO_PUBLIC_SUPABASE_URL &&
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
  ) {
    return new SupabaseSyncRepository(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY
    );
  }

  return new LocalAsyncStorageRepository();
}
