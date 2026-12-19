import { getSupabaseClient } from "./db";
import type {
  AnalyticsBreakdownItem,
  AnalyticsDailyActivity,
  AnalyticsEventPayload,
  AnalyticsRecentEvent,
  AnalyticsStatsResponse,
  AnalyticsTopPageItem,
  AnalyticsTotals,
  Env,
  SiteEventRow,
} from "./types";

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function normalizeMetadata(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return {};
}

function parseSiteEvent(row: Record<string, unknown>): SiteEventRow {
  return {
    id: toNumber(row.id),
    event_name: String(row.event_name),
    user_id: row.user_id === null ? null : toNumber(row.user_id),
    user_email: row.user_email === null ? null : String(row.user_email),
    visitor_id: String(row.visitor_id),
    session_id: String(row.session_id),
    path: row.path === null ? null : String(row.path),
    referrer: row.referrer === null ? null : String(row.referrer),
    metadata: normalizeMetadata(row.metadata),
    created_at: String(row.created_at),
  };
}

function formatPath(path: string | null): string {
  return path && path.trim() ? path.trim() : "Unknown";
}

function emptyDailyBucket(date: string) {
  return {
    date,
    events: 0,
    uniqueVisitors: new Set<string>(),
    pageViews: 0,
    quizGenerated: 0,
    quizStarted: 0,
    quizSubmitted: 0,
  };
}

export async function logAnalyticsEvent(env: Env, payload: AnalyticsEventPayload): Promise<SiteEventRow> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("site_events")
    .insert({
      event_name: payload.event_name.trim().toLowerCase(),
      user_id: payload.user_id ?? null,
      user_email: payload.user_email?.trim() ?? null,
      visitor_id: payload.visitor_id.trim(),
      session_id: payload.session_id.trim(),
      path: payload.path?.trim() ?? null,
      referrer: payload.referrer?.trim() ?? null,
      metadata: payload.metadata ?? {},
      created_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to log analytics event");
  }

  return parseSiteEvent(data as Record<string, unknown>);
}

export async function getAdminAnalyticsStats(
  env: Env,
  rangeDays: number,
): Promise<AnalyticsStatsResponse> {
  const supabase = getSupabaseClient(env);
  const since = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("site_events")
    .select("*")
    .gte("created_at", since)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const events = (data ?? []).map((row) => parseSiteEvent(row as Record<string, unknown>));
  const eventCounts = new Map<string, number>();
  const topPages = new Map<string, number>();
  const uniqueVisitors = new Set<string>();
  const uniqueSessions = new Set<string>();
  const activeUsers = new Set<number>();
  const dailyBuckets = new Map<string, ReturnType<typeof emptyDailyBucket>>();

  for (const event of events) {
    const eventName = event.event_name;
    eventCounts.set(eventName, (eventCounts.get(eventName) ?? 0) + 1);
    uniqueVisitors.add(event.visitor_id);
    uniqueSessions.add(event.session_id);

    if (event.user_id !== null) {
      activeUsers.add(event.user_id);
    }

    if (event.path) {
      const page = formatPath(event.path);
      topPages.set(page, (topPages.get(page) ?? 0) + 1);
    }

    const dateKey = new Date(event.created_at).toISOString().slice(0, 10);
    const bucket = dailyBuckets.get(dateKey) ?? emptyDailyBucket(dateKey);
    bucket.events += 1;
    bucket.uniqueVisitors.add(event.visitor_id);

    if (eventName === "page_view") {
      bucket.pageViews += 1;
    } else if (eventName === "quiz_generated") {
      bucket.quizGenerated += 1;
    } else if (eventName === "quiz_started") {
      bucket.quizStarted += 1;
    } else if (eventName === "quiz_submitted") {
      bucket.quizSubmitted += 1;
    }

    dailyBuckets.set(dateKey, bucket);
  }

  const dailyActivity: AnalyticsDailyActivity[] = [...dailyBuckets.values()]
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((bucket) => ({
      date: bucket.date,
      events: bucket.events,
      unique_visitors: bucket.uniqueVisitors.size,
      page_views: bucket.pageViews,
      quiz_generated: bucket.quizGenerated,
      quiz_started: bucket.quizStarted,
      quiz_submitted: bucket.quizSubmitted,
    }));

  const recentEvents: AnalyticsRecentEvent[] = events.slice(0, 25).map((event) => ({
    id: event.id,
    event_name: event.event_name,
    user_id: event.user_id,
    user_email: event.user_email,
    visitor_id: event.visitor_id,
    session_id: event.session_id,
    path: event.path,
    referrer: event.referrer,
    metadata: event.metadata,
    created_at: event.created_at,
  }));

  const totals: AnalyticsTotals = {
    events: events.length,
    unique_visitors: uniqueVisitors.size,
    unique_sessions: uniqueSessions.size,
    active_users: activeUsers.size,
    page_views: eventCounts.get("page_view") ?? 0,
    quiz_generated: eventCounts.get("quiz_generated") ?? 0,
    quiz_started: eventCounts.get("quiz_started") ?? 0,
    quiz_submitted: eventCounts.get("quiz_submitted") ?? 0,
  };

  const eventBreakdown: AnalyticsBreakdownItem[] = [...eventCounts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([event_name, count]) => ({ event_name, count }));

  const topPagesItems: AnalyticsTopPageItem[] = [...topPages.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 10)
    .map(([path, count]) => ({ path, count }));

  return {
    window_days: rangeDays,
    totals,
    daily_activity: dailyActivity,
    event_breakdown: eventBreakdown,
    top_pages: topPagesItems,
    recent_events: recentEvents,
  };
}
