import type { VercelRequest } from '@vercel/node';

export type AiQuotaKind = 'epilogue' | 'media';

const memoryCounters = new Map<string, number>();

function todayKey(): string {
  // Beijing date (UTC+8)
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export async function checkAndConsumeAiQuota(
  req: VercelRequest,
  kind: AiQuotaKind,
  dailyLimit: number,
): Promise<{ ok: true; used: number; limit: number } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    // If Supabase env vars are not present in serverless runtime, allow gracefully
    return { ok: true, used: 0, limit: dailyLimit };
  }

  if (!token) {
    return { ok: false, status: 401, error: '请先登录后再使用 AI 功能' };
  }

  // 1. Verify user JWT with Supabase Auth
  let userId = '';
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supabaseAnonKey,
      },
    });
    if (!userRes.ok) {
      return { ok: false, status: 401, error: '登录状态已失效，请刷新页面重新登录' };
    }
    const userData = (await userRes.json()) as { id?: string };
    userId = userData.id || '';
    if (!userId) {
      return { ok: false, status: 401, error: '无法验证用户身份' };
    }
  } catch {
    return { ok: false, status: 502, error: '身份校验服务暂时不可用，请稍后重试' };
  }

  const day = todayKey();
  const restHeaders = {
    Authorization: `Bearer ${token}`,
    apikey: supabaseAnonKey,
    'Content-Type': 'application/json',
  };

  // 2. Read & increment daily quota in public.summary_awards (scope='ai_quota', period_key=YYYY-MM-DD)
  try {
    const queryUrl = `${supabaseUrl}/rest/v1/summary_awards?user_id=eq.${encodeURIComponent(
      userId,
    )}&scope=eq.ai_quota&period_key=eq.${encodeURIComponent(day)}&select=awards`;
    const getRes = await fetch(queryUrl, { headers: restHeaders });
    if (getRes.ok) {
      const rows = (await getRes.json()) as Array<{ awards?: Record<string, number> }>;
      const currentObj: Record<string, number> =
        rows[0]?.awards && typeof rows[0].awards === 'object' && !Array.isArray(rows[0].awards)
          ? { ...rows[0].awards }
          : {};
      const used = Number(currentObj[kind] || 0);
      if (used >= dailyLimit) {
        const label = kind === 'epilogue' ? '总结寄语' : '书影音 AI 补全';
        return {
          ok: false,
          status: 429,
          error: `今日${label}次数已达上限（${dailyLimit} 次/天），明天再来吧`,
        };
      }
      currentObj[kind] = used + 1;
      await fetch(`${supabaseUrl}/rest/v1/summary_awards?on_conflict=user_id,scope,period_key`, {
        method: 'POST',
        headers: {
          ...restHeaders,
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          user_id: userId,
          scope: 'ai_quota',
          period_key: day,
          awards: currentObj,
          updated_at: new Date().toISOString(),
        }),
      });
      return { ok: true, used: used + 1, limit: dailyLimit };
    }
  } catch {
    // Fall back to in-memory counter if table isn't migrated yet
  }

  // Fallback in-memory counter
  const memKey = `${userId}:${kind}:${day}`;
  const used = memoryCounters.get(memKey) || 0;
  if (used >= dailyLimit) {
    const label = kind === 'epilogue' ? '总结寄语' : '书影音 AI 补全';
    return {
      ok: false,
      status: 429,
      error: `今日${label}次数已达上限（${dailyLimit} 次/天），明天再来吧`,
    };
  }
  memoryCounters.set(memKey, used + 1);
  return { ok: true, used: used + 1, limit: dailyLimit };
}
