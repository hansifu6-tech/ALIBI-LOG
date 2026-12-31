import { supabase } from '../supabase';

function localKey(scope: string, periodKey: string) {
  return `alibi_${scope}_awards_v1_${periodKey}`;
}

export function loadLocalAwards<T>(scope: string, periodKey: string): T[] {
  try {
    const raw = localStorage.getItem(localKey(scope, periodKey));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalAwards<T>(scope: string, periodKey: string, list: T[]) {
  try {
    localStorage.setItem(localKey(scope, periodKey), JSON.stringify(list));
  } catch {
    // ignore quota
  }
}

export async function fetchCloudAwards<T>(scope: string, periodKey: string): Promise<T[] | null> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) return null;

    const { data, error } = await supabase
      .from('summary_awards')
      .select('awards')
      .eq('user_id', uid)
      .eq('scope', scope)
      .eq('period_key', periodKey)
      .maybeSingle();

    if (error) return null;
    if (data && Array.isArray(data.awards)) {
      const list = data.awards as T[];
      saveLocalAwards(scope, periodKey, list);
      return list;
    }
    return null;
  } catch {
    return null;
  }
}

export async function pushCloudAwards<T>(scope: string, periodKey: string, list: T[]): Promise<void> {
  saveLocalAwards(scope, periodKey, list);
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) return;

    await supabase.from('summary_awards').upsert(
      {
        user_id: uid,
        scope,
        period_key: periodKey,
        awards: list,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,scope,period_key' },
    );
  } catch {
    // gracefully fall back to localStorage if table not yet migrated
  }
}
