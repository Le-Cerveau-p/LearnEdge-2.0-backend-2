import { getSupabaseClient, getQuestionsByQuizId, getQuizById } from "./db";
import type {
  AccountOverviewResponse,
  ClassroomPerformanceResponse,
  ClassroomInviteRow,
  ClassroomQuizRow,
  ClassroomQuizPerformanceRow,
  ClassroomNotificationRow,
  ClassroomParticipantRow,
  ClassroomRow,
  ClassroomTrendItem,
  Env,
  PersonalizationProfileRow,
  QuizMetadataRow,
  QuizShareRow,
  QuizSummaryResponse,
  UserRow,
  SubscriptionRow,
  AuthUserResponse,
} from "./types";

const PAID_PLANS = new Set(["pro", "educator"]);
const EDUCATOR_PLANS = new Set(["educator"]);

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function normalizePlan(plan: string | null | undefined): string {
  const value = (plan ?? "free").trim().toLowerCase();
  if (!["free", "pro", "educator"].includes(value)) {
    throw new Error("Invalid plan");
  }
  return value;
}

function getAdminEmail(env: Env): string {
  return (env.ADMIN_EMAIL ?? "admin@learnedge.com").trim().toLowerCase();
}

async function isAdminUser(env: Env, userId: number): Promise<boolean> {
  const user = await getUserById(env, userId);
  return user ? user.email.trim().toLowerCase() === getAdminEmail(env) : false;
}

function parseSubscription(row: Record<string, unknown>): SubscriptionRow {
  return {
    id: toNumber(row.id),
    user_id: toNumber(row.user_id),
    plan: String(row.plan),
    status: String(row.status),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseProfile(row: Record<string, unknown>): PersonalizationProfileRow {
  return {
    id: toNumber(row.id),
    user_id: toNumber(row.user_id),
    name: String(row.name),
    about_you: String(row.about_you ?? ""),
    question_style: String(row.question_style ?? ""),
    answer_format: String(row.answer_format ?? ""),
    additional_instructions: String(row.additional_instructions ?? ""),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseMetadata(row: Record<string, unknown>): QuizMetadataRow {
  return {
    quiz_id: toNumber(row.quiz_id),
    owner_id: row.owner_id === null ? null : toNumber(row.owner_id),
    personalization_profile_id: row.personalization_profile_id === null ? null : toNumber(row.personalization_profile_id),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseShare(row: Record<string, unknown>): QuizShareRow {
  return {
    id: toNumber(row.id),
    quiz_id: toNumber(row.quiz_id),
    owner_id: toNumber(row.owner_id),
    classroom_id: row.classroom_id === null ? null : toNumber(row.classroom_id),
    token: String(row.token),
    share_mode: String(row.share_mode),
    created_at: String(row.created_at),
    revoked_at: row.revoked_at === null ? null : String(row.revoked_at),
  };
}

function parseClassroom(row: Record<string, unknown>): ClassroomRow {
  return {
    id: toNumber(row.id),
    owner_id: toNumber(row.owner_id),
    name: String(row.name),
    description: String(row.description ?? ""),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseClassroomStudent(row: Record<string, unknown>): ClassroomParticipantRow {
  return {
    id: toNumber(row.id),
    classroom_id: toNumber(row.classroom_id),
    student_email: String(row.student_email),
    student_user_id: row.student_user_id === null ? null : toNumber(row.student_user_id),
    status: String(row.status),
    role: String(row.role ?? "student"),
    accepted_at: row.accepted_at === null ? null : String(row.accepted_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    plan: row.plan === null || row.plan === undefined ? null : String(row.plan),
  };
}

function parseClassroomQuiz(row: Record<string, unknown>): ClassroomQuizRow {
  return {
    id: toNumber(row.id),
    classroom_id: toNumber(row.classroom_id),
    quiz_id: toNumber(row.quiz_id),
    assigned_by_user_id: toNumber(row.assigned_by_user_id),
    created_at: String(row.created_at),
  };
}

function parseNotification(row: Record<string, unknown>): ClassroomNotificationRow {
  return {
    id: toNumber(row.id),
    user_id: toNumber(row.user_id),
    classroom_id: row.classroom_id === null ? null : toNumber(row.classroom_id),
    classroom_student_id: row.classroom_student_id === null ? null : toNumber(row.classroom_student_id),
    quiz_id: row.quiz_id === null ? null : toNumber(row.quiz_id),
    actor_user_id: row.actor_user_id === null ? null : toNumber(row.actor_user_id),
    notification_type: String(row.notification_type),
    title: String(row.title),
    message: String(row.message ?? ""),
    is_read: Boolean(row.is_read),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseInvite(row: Record<string, unknown>): ClassroomInviteRow {
  return {
    id: toNumber(row.id),
    classroom_id: toNumber(row.classroom_id),
    classroom_name: String(row.classroom_name ?? ""),
    classroom_description: String(row.classroom_description ?? ""),
    student_email: String(row.student_email),
    student_user_id: row.student_user_id === null ? null : toNumber(row.student_user_id),
    status: String(row.status),
    role: String(row.role ?? "student"),
    accepted_at: row.accepted_at === null ? null : String(row.accepted_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function parseParticipant(row: Record<string, unknown>): ClassroomParticipantRow {
  return {
    id: toNumber(row.id),
    classroom_id: toNumber(row.classroom_id),
    student_email: String(row.student_email),
    student_user_id: row.student_user_id === null ? null : toNumber(row.student_user_id),
    status: String(row.status),
    role: String(row.role ?? "student"),
    accepted_at: row.accepted_at === null ? null : String(row.accepted_at),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    plan: row.plan === null || row.plan === undefined ? null : String(row.plan),
  };
}

function parseTrendItem(row: Record<string, unknown>): ClassroomTrendItem {
  return {
    quiz_id: toNumber(row.quiz_id),
    quiz_title: String(row.quiz_title ?? row.title ?? ""),
    score: Number(row.score ?? 0),
    total: toNumber(row.total),
    percentage: Number(row.percentage ?? 0),
    created_at: String(row.created_at),
  };
}

function parseQuizPerformance(row: Record<string, unknown>): ClassroomQuizPerformanceRow {
  return {
    quiz_id: toNumber(row.quiz_id),
    title: String(row.title),
    question_type: String(row.question_type),
    assigned_at: String(row.assigned_at),
    attempts: toNumber(row.attempts),
    average_score: Number(row.average_score ?? 0),
    highest_score: Number(row.highest_score ?? 0),
    lowest_score: Number(row.lowest_score ?? 0),
  };
}

function parseUser(row: Record<string, unknown>, plan = "free"): AuthUserResponse {
  return {
    id: toNumber(row.id),
    name: String(row.name ?? String(row.email).split("@", 1)[0]),
    email: String(row.email),
    plan,
    created_at: String(row.created_at),
  };
}

async function getOrCreateSubscription(env: Env, userId: number): Promise<SubscriptionRow> {
  const supabase = getSupabaseClient(env);
  const admin = await isAdminUser(env, userId);
  const { data, error } = await supabase.from("user_subscriptions").select("*").eq("user_id", userId).maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (data) {
    const subscription = parseSubscription(data as Record<string, unknown>);
    if (admin && subscription.plan !== "educator") {
      const updatedAt = new Date().toISOString();
      const { data: updated, error: updateError } = await supabase
        .from("user_subscriptions")
        .update({ plan: "educator", status: "active", updated_at: updatedAt })
        .eq("id", subscription.id)
        .select("*")
        .single();
      if (updateError || !updated) {
        throw new Error(updateError?.message ?? "Failed to update subscription");
      }
      return parseSubscription(updated as Record<string, unknown>);
    }
    return subscription;
  }

  const createdAt = new Date().toISOString();
  const { data: inserted, error: insertError } = await supabase
    .from("user_subscriptions")
    .insert({ user_id: userId, plan: admin ? "educator" : "free", status: "active", created_at: createdAt, updated_at: createdAt })
    .select("*")
    .single();

  if (insertError || !inserted) {
    throw new Error(insertError?.message ?? "Failed to create subscription");
  }

  return parseSubscription(inserted as Record<string, unknown>);
}

export async function ensureUserSubscription(env: Env, userId: number): Promise<SubscriptionRow> {
  return getOrCreateSubscription(env, userId);
}

export async function updateUserSubscription(env: Env, userId: number, plan: string): Promise<SubscriptionRow> {
  const supabase = getSupabaseClient(env);
  if (await isAdminUser(env, userId)) {
    return getOrCreateSubscription(env, userId);
  }
  const normalizedPlan = normalizePlan(plan);
  const current = await getOrCreateSubscription(env, userId);
  const updatedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("user_subscriptions")
    .update({ plan: normalizedPlan, status: "active", updated_at: updatedAt })
    .eq("id", current.id)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to update subscription");
  }

  return parseSubscription(data as Record<string, unknown>);
}

export async function getUserSubscription(env: Env, userId: number): Promise<SubscriptionRow> {
  return getOrCreateSubscription(env, userId);
}

export function serializeUserWithPlan(env: Env, user: UserRow, subscription: SubscriptionRow): AuthUserResponse {
  const effectivePlan = user.email.trim().toLowerCase() === getAdminEmail(env) ? "educator" : subscription.plan;
  return parseUser(user as unknown as Record<string, unknown>, effectivePlan);
}

function buildDisplayName(email: string): string {
  const localPart = email.split("@", 1)[0].replace(/[._]+/g, " ").trim();
  return localPart ? localPart.replace(/\b\w/g, (letter) => letter.toUpperCase()) : email;
}

async function getUserById(env: Env, userId: number): Promise<AuthUserResponse | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("users").select("*").eq("id", userId).maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data ? parseUser(data as Record<string, unknown>) : null;
}

async function getClassroomById(env: Env, classroomId: number): Promise<ClassroomRow | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("classrooms").select("*").eq("id", classroomId).maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data ? parseClassroom(data as Record<string, unknown>) : null;
}

async function getClassroomActiveStudents(env: Env, classroomId: number): Promise<ClassroomParticipantRow[]> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("classroom_students")
    .select("*, users:student_user_id(id,email,created_at)")
    .eq("classroom_id", classroomId)
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error(error.message);
  }
  const rows = (data ?? []).map((row) => parseParticipant(row as Record<string, unknown>));
  const userIds = rows.map((row) => row.student_user_id).filter((value): value is number => value !== null);
  const { data: subscriptionData, error: subscriptionError } = userIds.length
    ? await supabase.from("user_subscriptions").select("user_id, plan").in("user_id", userIds)
    : { data: [], error: null };
  if (subscriptionError) {
    throw new Error(subscriptionError.message);
  }
  const planByUserId = new Map<number, string>();
  for (const row of subscriptionData ?? []) {
    const subscription = row as Record<string, unknown>;
    planByUserId.set(toNumber(subscription.user_id), String(subscription.plan));
  }
  return rows.map((row) => ({
    ...row,
    plan: row.student_user_id == null ? null : planByUserId.get(row.student_user_id) ?? null,
  }));
}

async function getClassroomParticipants(env: Env, classroomId: number): Promise<ClassroomParticipantRow[]> {
  const classroom = await getClassroomById(env, classroomId);
  if (!classroom) {
    throw new Error("Classroom not found");
  }
  const participants = await getClassroomActiveStudents(env, classroomId);
  const owner = await getUserById(env, classroom.owner_id);
  const ownerSubscription = await getOrCreateSubscription(env, classroom.owner_id);
  const ownerParticipant: ClassroomParticipantRow = {
    id: 0,
    classroom_id: classroom.id,
    student_email: owner?.email ?? "",
    student_user_id: classroom.owner_id,
    status: "active",
    role: "owner",
    accepted_at: classroom.created_at,
    created_at: classroom.created_at,
    updated_at: classroom.updated_at,
    plan: ownerSubscription.plan,
  };
  return [ownerParticipant, ...participants];
}

async function getPendingInvites(env: Env, userId: number): Promise<ClassroomInviteRow[]> {
  const user = await getUserById(env, userId);
  if (!user) {
    throw new Error("User not found");
  }
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("classroom_students")
    .select("id, classroom_id, student_email, student_user_id, status, role, accepted_at, created_at, updated_at, classrooms(name, description)")
    .eq("status", "pending")
    .ilike("student_email", user.email.toLowerCase())
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => {
    const invite = row as Record<string, unknown>;
    const classroom = (invite.classrooms as Record<string, unknown> | null) ?? {};
    return parseInvite({
      ...invite,
      classroom_name: classroom.name ?? "",
      classroom_description: classroom.description ?? "",
    });
  });
}

async function getNotifications(env: Env, userId: number): Promise<ClassroomNotificationRow[]> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("classroom_notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => parseNotification(row as Record<string, unknown>));
}

async function getClassroomCounts(env: Env, classroomId: number): Promise<{ student_count: number; quiz_count: number }> {
  const supabase = getSupabaseClient(env);
  const { count: studentCount, error: studentError } = await supabase
    .from("classroom_students")
    .select("*", { count: "exact", head: true })
    .eq("classroom_id", classroomId)
    .eq("status", "active");
  if (studentError) {
    throw new Error(studentError.message);
  }
  const { count: quizCount, error: quizError } = await supabase
    .from("classroom_quizzes")
    .select("*", { count: "exact", head: true })
    .eq("classroom_id", classroomId);
  if (quizError) {
    throw new Error(quizError.message);
  }
  return { student_count: studentCount ?? 0, quiz_count: quizCount ?? 0 };
}

async function getJoinedClassrooms(env: Env, userId: number): Promise<AccountOverviewResponse["joined_classrooms"]> {
  const user = await getUserById(env, userId);
  if (!user) {
    throw new Error("User not found");
  }
  const supabase = getSupabaseClient(env);
  const [owned, memberships] = await Promise.all([
    supabase.from("classrooms").select("*").eq("owner_id", userId).order("created_at", { ascending: false }),
    supabase
      .from("classroom_students")
      .select("id, classroom_id, student_email, student_user_id, status, role, accepted_at, created_at, updated_at, classrooms(id, owner_id, name, description, created_at, updated_at)")
      .eq("status", "active")
      .or(`student_user_id.eq.${userId},student_email.ilike.${user.email.toLowerCase()}`),
  ]);
  if (owned.error) {
    throw new Error(owned.error.message);
  }
  if (memberships.error) {
    throw new Error(memberships.error.message);
  }

  const ownSummaries = await Promise.all((owned.data ?? []).map(async (row) => {
    const classroom = parseClassroom(row as Record<string, unknown>);
    const counts = await getClassroomCounts(env, classroom.id);
    return {
      id: classroom.id,
      owner_id: classroom.owner_id,
      name: classroom.name,
      description: classroom.description,
      student_count: counts.student_count,
      quiz_count: counts.quiz_count,
      role: "owner",
      status: "active",
      created_at: classroom.created_at,
      updated_at: classroom.updated_at,
    };
  }));

  const memberSummaries = (memberships.data ?? []).map((row) => {
    const membership = row as Record<string, unknown>;
    const classroom = (membership.classrooms as Record<string, unknown> | null) ?? {};
    return {
      id: toNumber(classroom.id),
      owner_id: toNumber(classroom.owner_id),
      name: String(classroom.name ?? ""),
      description: String(classroom.description ?? ""),
      student_count: 0,
      quiz_count: 0,
      role: String(membership.role ?? "student"),
      status: String(membership.status ?? "active"),
      created_at: String(classroom.created_at ?? membership.created_at),
      updated_at: String(classroom.updated_at ?? membership.updated_at),
    };
  });

  const merged = [...ownSummaries, ...memberSummaries];
  const deduped = new Map<number, (typeof merged)[number]>();
  for (const classroom of merged) {
    deduped.set(classroom.id, classroom);
  }
  return [...deduped.values()];
}

async function getOwnedClassrooms(env: Env, userId: number): Promise<AccountOverviewResponse["classrooms"]> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("classrooms").select("*").eq("owner_id", userId).order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  const rows = (data ?? []).map((row) => parseClassroom(row as Record<string, unknown>));
  return Promise.all(rows.map(async (classroom) => {
    const counts = await getClassroomCounts(env, classroom.id);
    return {
      id: classroom.id,
      owner_id: classroom.owner_id,
      name: classroom.name,
      description: classroom.description,
      student_count: counts.student_count,
      quiz_count: counts.quiz_count,
      role: "owner",
      status: "active",
      created_at: classroom.created_at,
      updated_at: classroom.updated_at,
    };
  }));
}

async function getClassroomQuizPerformance(env: Env, classroomId: number): Promise<ClassroomQuizPerformanceRow[]> {
  const supabase = getSupabaseClient(env);
  const { data: assignmentData, error: assignmentError } = await supabase
    .from("classroom_quizzes")
    .select("id, classroom_id, quiz_id, assigned_by_user_id, created_at")
    .eq("classroom_id", classroomId)
    .order("created_at", { ascending: false });
  if (assignmentError) {
    throw new Error(assignmentError.message);
  }

  const quizIds = (assignmentData ?? []).map((row) => toNumber((row as Record<string, unknown>).quiz_id));
  const quizzes =
    quizIds.length > 0
      ? await supabase.from("quizzes").select("id,title,question_type").in("id", quizIds)
      : { data: [], error: null };
  if (quizzes.error) {
    throw new Error(quizzes.error.message);
  }

  const { data: attemptsData, error: attemptsError } = await supabase
    .from("attempts")
    .select("id, quiz_id, user_id, score, total, created_at")
    .in("quiz_id", quizIds.length > 0 ? quizIds : [-1]);
  if (attemptsError) {
    throw new Error(attemptsError.message);
  }

  const { data: studentsData, error: studentsError } = await supabase
    .from("classroom_students")
    .select("student_email")
    .eq("classroom_id", classroomId)
    .eq("status", "active");
  if (studentsError) {
    throw new Error(studentsError.message);
  }

  const studentEmails = new Set((studentsData ?? []).map((row) => String((row as Record<string, unknown>).student_email).toLowerCase()));
  const quizzesById = new Map<number, { title: string; question_type: string }>();
  for (const row of quizzes.data ?? []) {
    const quiz = row as Record<string, unknown>;
    quizzesById.set(toNumber(quiz.id), { title: String(quiz.title), question_type: String(quiz.question_type) });
  }

  const attempts = (attemptsData ?? []).map((row) => row as Record<string, unknown>);
  const attemptUserIds = [...new Set(attempts.map((row) => (row.user_id === null ? null : toNumber(row.user_id))).filter((value): value is number => value !== null))];
  const { data: usersData, error: usersError } =
    attemptUserIds.length > 0
      ? await supabase.from("users").select("id,email").in("id", attemptUserIds)
      : { data: [], error: null };
  if (usersError) {
    throw new Error(usersError.message);
  }
  const emailByUserId = new Map<number, string>();
  for (const row of usersData ?? []) {
    const user = row as Record<string, unknown>;
    emailByUserId.set(toNumber(user.id), String(user.email).toLowerCase());
  }

  return (assignmentData ?? []).map((row) => {
    const assignment = row as Record<string, unknown>;
    const quizId = toNumber(assignment.quiz_id);
    const scores = attempts
      .filter((attempt) => toNumber(attempt.quiz_id) === quizId)
      .map((attempt) => {
        const userId = attempt.user_id === null ? null : toNumber(attempt.user_id);
        if (userId === null) {
          return null;
        }
        const email = emailByUserId.get(userId);
        if (!email || !studentEmails.has(email)) {
          return null;
        }
        const total = toNumber(attempt.total);
        return total > 0 ? (toNumber(attempt.score) / total) * 100 : 0;
      })
      .filter((value): value is number => value !== null);
    const quizInfo = quizzesById.get(quizId);
    return parseQuizPerformance({
      quiz_id: quizId,
      title: quizInfo?.title ?? "Untitled quiz",
      question_type: quizInfo?.question_type ?? "objective",
      assigned_at: assignment.created_at,
      attempts: scores.length,
      average_score: scores.length > 0 ? Math.round((scores.reduce((sum, value) => sum + value, 0) / scores.length) * 10) / 10 : 0,
      highest_score: scores.length > 0 ? Math.max(...scores) : 0,
      lowest_score: scores.length > 0 ? Math.min(...scores) : 0,
    });
  });
}

async function getStudentTrend(env: Env, classroomId: number, userId: number): Promise<ClassroomTrendItem[]> {
  const supabase = getSupabaseClient(env);
  const { data: assignmentData, error: assignmentError } = await supabase
    .from("classroom_quizzes")
    .select("quiz_id")
    .eq("classroom_id", classroomId);
  if (assignmentError) {
    throw new Error(assignmentError.message);
  }
  const quizIds = (assignmentData ?? []).map((row) => toNumber((row as Record<string, unknown>).quiz_id));
  if (quizIds.length === 0) {
    return [];
  }

  const { data: attemptsData, error: attemptsError } = await supabase
    .from("attempts")
    .select("quiz_id, score, total, created_at")
    .eq("user_id", userId)
    .in("quiz_id", quizIds)
    .order("created_at", { ascending: true });
  if (attemptsError) {
    throw new Error(attemptsError.message);
  }

  const { data: quizData, error: quizError } = await supabase
    .from("quizzes")
    .select("id,title")
    .in("id", quizIds);
  if (quizError) {
    throw new Error(quizError.message);
  }

  const quizById = new Map<number, string>();
  for (const row of quizData ?? []) {
    const quiz = row as Record<string, unknown>;
    quizById.set(toNumber(quiz.id), String(quiz.title));
  }

  return (attemptsData ?? []).map((row) =>
    parseTrendItem({
      ...row,
      quiz_title: quizById.get(toNumber((row as Record<string, unknown>).quiz_id)) ?? "Untitled quiz",
      percentage:
        Number((row as Record<string, unknown>).total) > 0
          ? (toNumber((row as Record<string, unknown>).score) / toNumber((row as Record<string, unknown>).total)) * 100
          : 0,
    }),
  );
}

async function createClassroomNotificationRows(
  env: Env,
  classroomId: number,
  actorUserId: number | null,
  notificationType: string,
  title: string,
  message: string,
  quizId: number | null = null,
): Promise<void> {
  const supabase = getSupabaseClient(env);
  const { data: members, error } = await supabase
    .from("classroom_students")
    .select("id, student_user_id, status")
    .eq("classroom_id", classroomId)
    .eq("status", "active");
  if (error) {
    throw new Error(error.message);
  }
  if (!members || members.length === 0) {
    return;
  }

  const rows = members
    .map((row) => row as Record<string, unknown>)
    .filter((row) => row.student_user_id !== null)
    .map((row) => ({
      user_id: toNumber(row.student_user_id),
      classroom_id: classroomId,
      quiz_id: quizId,
      actor_user_id: actorUserId,
      notification_type: notificationType,
      title,
      message,
      is_read: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));
  if (rows.length === 0) {
    return;
  }

  const { error: insertError } = await supabase.from("classroom_notifications").insert(rows);
  if (insertError) {
    throw new Error(insertError.message);
  }
}

export async function getAccountOverview(env: Env, userId: number): Promise<AccountOverviewResponse> {
  const user = await getUserById(env, userId);
  if (!user) {
    throw new Error("User not found");
  }

  const subscription = await getOrCreateSubscription(env, userId);
  const supabase = getSupabaseClient(env);
  const { data: profileData, error: profileError } = await supabase
    .from("personalization_profiles")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (profileError) {
    throw new Error(profileError.message);
  }

  const { data: metadataData, error: metadataError } = await supabase
    .from("quiz_metadata")
    .select("*")
    .eq("owner_id", userId);
  if (metadataError) {
    throw new Error(metadataError.message);
  }

  const quizIds = (metadataData ?? []).map((row) => toNumber((row as Record<string, unknown>).quiz_id));
  const quizzes = quizIds.length
    ? await supabase.from("quizzes").select("*").in("id", quizIds).order("created_at", { ascending: false })
    : { data: [], error: null };
  if (quizzes.error) {
    throw new Error(quizzes.error.message);
  }

  const questionCounts = new Map<number, number>();
  if (quizIds.length > 0) {
    const { data: questionData, error: questionError } = await supabase
      .from("questions")
      .select("quiz_id")
      .in("quiz_id", quizIds);
    if (questionError) {
      throw new Error(questionError.message);
    }
    for (const row of questionData ?? []) {
      const quizId = toNumber((row as Record<string, unknown>).quiz_id);
      questionCounts.set(quizId, (questionCounts.get(quizId) ?? 0) + 1);
    }
  }

  const metadataByQuizId = new Map<number, QuizMetadataRow>();
  for (const row of metadataData ?? []) {
    const parsed = parseMetadata(row as Record<string, unknown>);
    metadataByQuizId.set(parsed.quiz_id, parsed);
  }

  const ownedQuizzes = (quizzes.data ?? []).map((row) => {
    const quiz = row as Record<string, unknown>;
    const quizId = toNumber(quiz.id);
    const metadata = metadataByQuizId.get(quizId);
    return {
      id: quizId,
      title: String(quiz.title),
      prompt: String(quiz.prompt),
      difficulty: String(quiz.difficulty),
      question_type: String(quiz.question_type),
      owner_id: metadata?.owner_id ?? null,
      personalization_profile_id: metadata?.personalization_profile_id ?? null,
      can_retake: true,
      created_at: String(quiz.created_at),
      question_count: questionCounts.get(quizId) ?? 0,
    };
  });

  const [classrooms, joinedClassrooms, invites, notifications] = await Promise.all([
    getOwnedClassrooms(env, userId),
    getJoinedClassrooms(env, userId),
    getPendingInvites(env, userId),
    getNotifications(env, userId),
  ]);

  return {
    user: {
      id: user.id,
      name: buildDisplayName(user.email),
      email: user.email,
      plan: subscription.plan,
      created_at: user.created_at,
    },
    subscription: {
      plan: subscription.plan,
      status: subscription.status,
      updated_at: subscription.updated_at,
    },
    profiles: (profileData ?? []).map((row) => parseProfile(row as Record<string, unknown>)),
    classrooms,
    joined_classrooms: joinedClassrooms,
    invites,
    notifications,
    unread_notification_count: notifications.filter((notification) => !notification.is_read).length,
    owned_quizzes: ownedQuizzes,
    limits: {
      max_profiles: 3,
    },
  };
}

export async function listPersonalizationProfiles(env: Env, userId: number): Promise<PersonalizationProfileRow[]> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("personalization_profiles")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => parseProfile(row as Record<string, unknown>));
}

export async function getPersonalizationProfileById(
  env: Env,
  profileId: number,
  userId: number,
): Promise<PersonalizationProfileRow | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("personalization_profiles")
    .select("*")
    .eq("id", profileId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data ? parseProfile(data as Record<string, unknown>) : null;
}

export async function createPersonalizationProfile(
  env: Env,
  input: {
    user_id: number;
    name: string;
    about_you: string;
    question_style: string;
    answer_format: string;
    additional_instructions: string;
  },
): Promise<PersonalizationProfileRow> {
  const subscription = await getOrCreateSubscription(env, input.user_id);
  if (!PAID_PLANS.has(subscription.plan)) {
    throw new Error("Upgrade to Pro to use personalization profiles");
  }

  const existing = await listPersonalizationProfiles(env, input.user_id);
  if (existing.length >= 3) {
    throw new Error("You can only create up to three profiles");
  }

  const supabase = getSupabaseClient(env);
  const createdAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("personalization_profiles")
    .insert({
      user_id: input.user_id,
      name: input.name.trim(),
      about_you: input.about_you.trim(),
      question_style: input.question_style.trim(),
      answer_format: input.answer_format.trim(),
      additional_instructions: input.additional_instructions.trim(),
      created_at: createdAt,
      updated_at: createdAt,
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create profile");
  }
  return parseProfile(data as Record<string, unknown>);
}

export async function updatePersonalizationProfile(
  env: Env,
  input: {
    profile_id: number;
    user_id: number;
    name: string;
    about_you: string;
    question_style: string;
    answer_format: string;
    additional_instructions: string;
  },
): Promise<PersonalizationProfileRow> {
  const supabase = getSupabaseClient(env);
  const subscription = await getOrCreateSubscription(env, input.user_id);
  if (!PAID_PLANS.has(subscription.plan)) {
    throw new Error("Upgrade to Pro to use personalization profiles");
  }

  const { data, error } = await supabase
    .from("personalization_profiles")
    .update({
      name: input.name.trim(),
      about_you: input.about_you.trim(),
      question_style: input.question_style.trim(),
      answer_format: input.answer_format.trim(),
      additional_instructions: input.additional_instructions.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.profile_id)
    .eq("user_id", input.user_id)
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Failed to update profile");
  }
  return parseProfile(data as Record<string, unknown>);
}

export async function deletePersonalizationProfile(env: Env, profileId: number, userId: number): Promise<void> {
  const supabase = getSupabaseClient(env);
  const { error } = await supabase.from("personalization_profiles").delete().eq("id", profileId).eq("user_id", userId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function getQuizMetadata(env: Env, quizId: number): Promise<QuizMetadataRow | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("quiz_metadata").select("*").eq("quiz_id", quizId).maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data ? parseMetadata(data as Record<string, unknown>) : null;
}

export async function upsertQuizMetadata(
  env: Env,
  input: {
    quiz_id: number;
    owner_id: number | null;
    personalization_profile_id: number | null;
  },
): Promise<QuizMetadataRow> {
  const supabase = getSupabaseClient(env);
  const existing = await getQuizMetadata(env, input.quiz_id);
  const payload = {
    quiz_id: input.quiz_id,
    owner_id: input.owner_id,
    personalization_profile_id: input.personalization_profile_id,
    updated_at: new Date().toISOString(),
    created_at: existing?.created_at ?? new Date().toISOString(),
  };

  const { data, error } = existing
    ? await supabase.from("quiz_metadata").update(payload).eq("quiz_id", input.quiz_id).select("*").single()
    : await supabase.from("quiz_metadata").insert(payload).select("*").single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save quiz metadata");
  }

  return parseMetadata(data as Record<string, unknown>);
}

export async function createQuizShare(
  env: Env,
  input: {
    quiz_id: number;
    owner_id: number;
    classroom_id?: number | null;
    share_mode: string;
  },
): Promise<QuizShareRow> {
  const supabase = getSupabaseClient(env);
  const token = crypto.randomUUID().replace(/-/g, "");
  const createdAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("quiz_shares")
    .insert({
      quiz_id: input.quiz_id,
      owner_id: input.owner_id,
      classroom_id: input.classroom_id ?? null,
      token,
      share_mode: input.share_mode,
      created_at: createdAt,
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create share");
  }
  return parseShare(data as Record<string, unknown>);
}

export async function getQuizShareByToken(
  env: Env,
  token: string,
  userId?: number | null,
): Promise<{ quiz: QuizSummaryResponse; questions: Awaited<ReturnType<typeof getQuestionsByQuizId>>; share: QuizShareRow }> {
  const supabase = getSupabaseClient(env);
  const { data: shareData, error: shareError } = await supabase
    .from("quiz_shares")
    .select("*")
    .eq("token", token)
    .is("revoked_at", null)
    .maybeSingle();
  if (shareError) {
    throw new Error(shareError.message);
  }
  if (!shareData) {
    throw new Error("Shared quiz not found");
  }

  const share = parseShare(shareData as Record<string, unknown>);
  const quiz = await getQuizById(env, share.quiz_id);
  if (!quiz) {
    throw new Error("Quiz not found");
  }
  if (share.share_mode === "classroom") {
    const accessible = await canAccessQuiz(env, share.quiz_id, userId ?? null);
    if (!accessible) {
      throw new Error("You do not have access to this classroom quiz");
    }
  }
  const questions = await getQuestionsByQuizId(env, share.quiz_id);
  const metadata = await getQuizMetadata(env, share.quiz_id);
  const canRetake = await quizCanRetake(env, share.quiz_id, userId ?? null);
  const finalCanRetake = share.share_mode === "classroom" && userId == null ? false : canRetake;
  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      prompt: quiz.prompt,
      difficulty: quiz.difficulty,
      question_type: quiz.question_type,
      owner_id: metadata?.owner_id ?? null,
      personalization_profile_id: metadata?.personalization_profile_id ?? null,
      can_retake: finalCanRetake,
      created_at: quiz.created_at,
    },
    questions,
    share,
  };
}

export async function quizCanRetake(env: Env, quizId: number, userId: number | null): Promise<boolean> {
  const supabase = getSupabaseClient(env);
  const { data: classroomRows, error: classroomError } = await supabase
    .from("classroom_quizzes")
    .select("id")
    .eq("quiz_id", quizId)
    .limit(1);
  if (classroomError) {
    throw new Error(classroomError.message);
  }

  if (!classroomRows || classroomRows.length === 0) {
    return true;
  }

  if (userId == null) {
    return false;
  }

  const { data: attempts, error: attemptError } = await supabase
    .from("attempts")
    .select("id")
    .eq("quiz_id", quizId)
    .eq("user_id", userId)
    .limit(1);
  if (attemptError) {
    throw new Error(attemptError.message);
  }
  return (attempts ?? []).length === 0;
}

export async function canAccessQuiz(env: Env, quizId: number, userId: number | null): Promise<boolean> {
  const supabase = getSupabaseClient(env);
  const { data: classroomRows, error: classroomError } = await supabase
    .from("classroom_quizzes")
    .select("classroom_id")
    .eq("quiz_id", quizId);
  if (classroomError) {
    throw new Error(classroomError.message);
  }

  if (!classroomRows || classroomRows.length === 0) {
    return true;
  }

  if (userId == null) {
    return false;
  }

  const metadata = await getQuizMetadata(env, quizId);
  if (metadata?.owner_id === userId) {
    return true;
  }

  const { data: userData, error: userError } = await supabase.from("users").select("email").eq("id", userId).maybeSingle();
  if (userError) {
    throw new Error(userError.message);
  }
  if (!userData) {
    return false;
  }

  const userEmail = String((userData as Record<string, unknown>).email).toLowerCase();
  const classroomIds = classroomRows.map((row) => toNumber((row as Record<string, unknown>).classroom_id));
  const { data: membershipData, error: membershipError } = await supabase
    .from("classroom_students")
    .select("id")
    .in("classroom_id", classroomIds)
    .ilike("student_email", userEmail)
    .limit(1);
  if (membershipError) {
    throw new Error(membershipError.message);
  }

  return (membershipData ?? []).length > 0;
}

export async function getEditableQuiz(
  env: Env,
  quizId: number,
  userId: number,
): Promise<{ quiz: QuizSummaryResponse; questions: Array<Record<string, unknown>> }> {
  const subscription = await getOrCreateSubscription(env, userId);
  if (!EDUCATOR_PLANS.has(subscription.plan)) {
    throw new Error("Upgrade to the Educator plan to edit quizzes");
  }

  const quiz = await getQuizById(env, quizId);
  if (!quiz) {
    throw new Error("Quiz not found");
  }

  const metadata = await getQuizMetadata(env, quizId);
  if (!metadata || metadata.owner_id !== userId) {
    throw new Error("You can only edit quizzes you own");
  }

  const questions = await getQuestionsByQuizId(env, quizId);
  const orderedQuestions = [...questions].sort((left, right) => left.id - right.id);

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      prompt: quiz.prompt,
      difficulty: quiz.difficulty,
      question_type: quiz.question_type,
      owner_id: metadata.owner_id ?? null,
      personalization_profile_id: metadata.personalization_profile_id ?? null,
      can_retake: true,
      created_at: quiz.created_at,
    },
    questions: orderedQuestions.map((question) => ({
      id: question.id,
      question_text: question.question_text,
      option_a: question.option_a,
      option_b: question.option_b,
      option_c: question.option_c,
      option_d: question.option_d,
      correct_answer: question.correct_answer,
      explanation: question.explanation,
    })),
  };
}

export async function updateQuizAndQuestions(
  env: Env,
  input: {
    quiz_id: number;
    user_id: number;
    title: string;
    prompt: string;
    difficulty: string;
    question_type: string;
    personalization_profile_id: number | null;
    questions: Array<Record<string, unknown>>;
  },
): Promise<{ quiz: QuizSummaryResponse; questions: Array<Record<string, unknown>> }> {
  const editable = await getEditableQuiz(env, input.quiz_id, input.user_id);
  const supabase = getSupabaseClient(env);

  const { error: quizError } = await supabase
    .from("quizzes")
    .update({
      title: input.title.trim(),
      prompt: input.prompt.trim(),
      difficulty: input.difficulty.trim(),
      question_type: input.question_type.trim(),
    })
    .eq("id", input.quiz_id);
  if (quizError) {
    throw new Error(quizError.message);
  }

  await upsertQuizMetadata(env, {
    quiz_id: input.quiz_id,
    owner_id: input.user_id,
    personalization_profile_id: input.personalization_profile_id,
  });

  const existingById = new Map<number, Record<string, unknown>>();
  for (const question of editable.questions) {
    if (typeof question.id === "number") {
      existingById.set(question.id, question);
    }
  }

  for (const question of input.questions) {
    const questionId = question.id === null || question.id === undefined ? null : Number(question.id);
    const payload = {
      quiz_id: input.quiz_id,
      question_text: String(question.question_text ?? "").trim(),
      option_a: String(question.option_a ?? "").trim(),
      option_b: String(question.option_b ?? "").trim(),
      option_c: String(question.option_c ?? "").trim(),
      option_d: String(question.option_d ?? "").trim(),
      correct_answer: String(question.correct_answer ?? "").trim(),
      explanation: String(question.explanation ?? "").trim(),
    };

    if (questionId && existingById.has(questionId)) {
      const { error } = await supabase.from("questions").update(payload).eq("id", questionId);
      if (error) {
        throw new Error(error.message);
      }
      continue;
    }

    const { error } = await supabase.from("questions").insert(payload);
    if (error) {
      throw new Error(error.message);
    }
  }

  const updated = await getEditableQuiz(env, input.quiz_id, input.user_id);
  return updated;
}

export async function createClassroom(
  env: Env,
  input: {
    user_id: number;
    name: string;
    description: string;
  },
): Promise<ClassroomRow> {
  const subscription = await getOrCreateSubscription(env, input.user_id);
  if (!EDUCATOR_PLANS.has(subscription.plan)) {
    throw new Error("Upgrade to the Educator plan to create classrooms");
  }

  const supabase = getSupabaseClient(env);
  const createdAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("classrooms")
    .insert({
      owner_id: input.user_id,
      name: input.name.trim(),
      description: input.description.trim(),
      created_at: createdAt,
      updated_at: createdAt,
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create classroom");
  }
  return parseClassroom(data as Record<string, unknown>);
}

export async function addClassroomStudent(
  env: Env,
  input: {
    classroom_id: number;
    owner_id: number;
    email: string;
  },
): Promise<ClassroomParticipantRow> {
  const classroom = await getClassroom(env, input.classroom_id);
  if (!classroom || classroom.owner_id !== input.owner_id) {
    throw new Error("Classroom not found");
  }

  const subscription = await getOrCreateSubscription(env, input.owner_id);
  if (!EDUCATOR_PLANS.has(subscription.plan)) {
    throw new Error("Upgrade to the Educator plan to manage classrooms");
  }

  const supabase = getSupabaseClient(env);
  const normalizedEmail = input.email.trim().toLowerCase();
  const { data: linkedUsers, error: userError } = await supabase.from("users").select("id,email").ilike("email", normalizedEmail).limit(1);
  if (userError) {
    throw new Error(userError.message);
  }
  const linkedUser = linkedUsers && linkedUsers.length > 0 ? (linkedUsers[0] as Record<string, unknown>) : null;

  const { data: existing, error: existingError } = await supabase
    .from("classroom_students")
    .select("*")
    .eq("classroom_id", input.classroom_id)
    .ilike("student_email", normalizedEmail)
    .maybeSingle();
  if (existingError) {
    throw new Error(existingError.message);
  }

  const payload = {
    classroom_id: input.classroom_id,
    student_email: normalizedEmail,
    student_user_id: linkedUser ? toNumber(linkedUser.id) : null,
    status: "pending",
    role: "student",
    accepted_at: null,
    invited_by_user_id: input.owner_id,
    updated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  const result = existing
    ? await supabase.from("classroom_students").update(payload).eq("id", toNumber((existing as Record<string, unknown>).id)).select("*").single()
    : await supabase.from("classroom_students").insert(payload).select("*").single();

  if (result.error || !result.data) {
    throw new Error(result.error?.message ?? "Failed to add student");
  }

  const student = parseParticipant(result.data as Record<string, unknown>);
  if (linkedUser) {
    await supabase.from("classroom_notifications").insert({
      user_id: toNumber(linkedUser.id),
      classroom_id: input.classroom_id,
      classroom_student_id: student.id,
      actor_user_id: input.owner_id,
      notification_type: "classroom_invite",
      title: `You were invited to ${classroom.name}`,
      message: `You were invited to join ${classroom.name}. Open the classroom to accept the invite.`,
      is_read: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  return student;
}

export async function assignQuizToClassroom(
  env: Env,
  input: {
    classroom_id: number;
    quiz_id: number;
    user_id: number;
  },
): Promise<{ assignment: ClassroomQuizRow; share: QuizShareRow }> {
  const classroom = await getClassroom(env, input.classroom_id);
  if (!classroom || classroom.owner_id !== input.user_id) {
    throw new Error("Classroom not found");
  }

  const subscription = await getOrCreateSubscription(env, input.user_id);
  if (!EDUCATOR_PLANS.has(subscription.plan)) {
    throw new Error("Upgrade to the Educator plan to manage classrooms");
  }

  const metadata = await getQuizMetadata(env, input.quiz_id);
  if (!metadata || metadata.owner_id !== input.user_id) {
    throw new Error("You can only assign quizzes you own");
  }

  const supabase = getSupabaseClient(env);
  const { data: existingAssignment, error: assignmentError } = await supabase
    .from("classroom_quizzes")
    .select("*")
    .eq("classroom_id", input.classroom_id)
    .eq("quiz_id", input.quiz_id)
    .maybeSingle();
  if (assignmentError) {
    throw new Error(assignmentError.message);
  }

  let assignmentRow: Record<string, unknown>;
  if (existingAssignment) {
    assignmentRow = existingAssignment as Record<string, unknown>;
  } else {
    const createdAt = new Date().toISOString();
    const { data, error } = await supabase
      .from("classroom_quizzes")
      .insert({
        classroom_id: input.classroom_id,
        quiz_id: input.quiz_id,
        assigned_by_user_id: input.user_id,
        created_at: createdAt,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(error?.message ?? "Failed to assign quiz");
    }
    assignmentRow = data as Record<string, unknown>;
  }

  const share = await createQuizShare(env, {
    quiz_id: input.quiz_id,
    owner_id: input.user_id,
    classroom_id: input.classroom_id,
    share_mode: "classroom",
  });

  await createClassroomNotificationRows(
    env,
    input.classroom_id,
    input.user_id,
    "classroom_quiz",
    `New quiz in ${classroom.name}`,
    `${metadata?.owner_id === input.user_id ? "A new quiz" : "A quiz"} was added to ${classroom.name}.`,
    input.quiz_id,
  );

  return {
    assignment: parseClassroomQuiz(assignmentRow),
    share,
  };
}

async function getClassroom(env: Env, classroomId: number): Promise<ClassroomRow | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("classrooms").select("*").eq("id", classroomId).maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data ? parseClassroom(data as Record<string, unknown>) : null;
}

export async function getClassroomPerformance(
  env: Env,
  input: {
    classroom_id: number;
    user_id: number;
    student_user_id?: number | null;
  },
): Promise<ClassroomPerformanceResponse> {
  const classroom = await getClassroom(env, input.classroom_id);
  if (!classroom) {
    throw new Error("Classroom not found");
  }

  const currentUser = await getUserById(env, input.user_id);
  if (!currentUser) {
    throw new Error("User not found");
  }

  const participants = await getClassroomParticipants(env, input.classroom_id);
  const currentParticipant = participants.find((participant) => participant.student_user_id === input.user_id || participant.student_email.toLowerCase() === currentUser.email.toLowerCase());
  const isOwner = classroom.owner_id === input.user_id;
  const isModerator = Boolean(currentParticipant && ["moderator", "owner"].includes(currentParticipant.role));
  const isParticipant = Boolean(currentParticipant && currentParticipant.status === "active");
  if (!isOwner && !isParticipant) {
    throw new Error("Classroom not found");
  }

  const currentSubscription = await getOrCreateSubscription(env, input.user_id);
  const selectedUserId = input.student_user_id ?? input.user_id;
  if (selectedUserId !== input.user_id && !isModerator) {
    throw new Error("You do not have access to this student");
  }

  if ((isOwner || isModerator) && currentSubscription.plan !== "educator") {
    throw new Error("Upgrade to the Educator plan to manage classrooms");
  }

  const selectedUser = await getUserById(env, selectedUserId);
  if (!selectedUser) {
    throw new Error("Student not found");
  }

  const selectedParticipant = participants.find(
    (participant) => participant.student_user_id === selectedUser.id || participant.student_email.toLowerCase() === selectedUser.email.toLowerCase(),
  );
  if (!selectedParticipant || selectedParticipant.status !== "active") {
    throw new Error("Student not found in this classroom");
  }

  const selectedRow = parseParticipant({
    ...selectedParticipant,
    plan: selectedParticipant.plan ?? null,
  });

  const quizzes = await getClassroomQuizPerformance(env, input.classroom_id);
  const trend = await getStudentTrend(env, input.classroom_id, selectedUser.id);
  const currentClassroomCounts = await getClassroomCounts(env, input.classroom_id);

  return {
    classroom: {
      id: classroom.id,
      owner_id: classroom.owner_id,
      name: classroom.name,
      description: classroom.description,
      student_count: currentClassroomCounts.student_count,
      quiz_count: currentClassroomCounts.quiz_count,
      role: isOwner ? "owner" : currentParticipant?.role ?? "student",
      status: currentParticipant?.status ?? "active",
      created_at: classroom.created_at,
      updated_at: classroom.updated_at,
    },
    participants,
    quizzes,
    trend,
    selected_student: selectedRow,
    is_moderator: isOwner || isModerator,
  };
}

export async function acceptClassroomInvite(
  env: Env,
  input: {
    student_id: number;
    user_id: number;
  },
): Promise<ClassroomParticipantRow> {
  const user = await getUserById(env, input.user_id);
  if (!user) {
    throw new Error("User not found");
  }
  const supabase = getSupabaseClient(env);
  const { data: invite, error } = await supabase
    .from("classroom_students")
    .select("*")
    .eq("id", input.student_id)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!invite) {
    throw new Error("Invite not found");
  }

  const inviteRow = parseParticipant(invite as Record<string, unknown>);
  if (inviteRow.status !== "pending") {
    throw new Error("Invite not found");
  }
  const normalizedEmail = user.email.toLowerCase();
  if (inviteRow.student_email.toLowerCase() !== normalizedEmail && inviteRow.student_user_id !== null && inviteRow.student_user_id !== input.user_id) {
    throw new Error("Invite does not belong to you");
  }

  const { data, error: updateError } = await supabase
    .from("classroom_students")
    .update({
      student_user_id: input.user_id,
      status: "active",
      accepted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.student_id)
    .select("*")
    .single();
  if (updateError || !data) {
    throw new Error(updateError?.message ?? "Failed to accept invite");
  }

  return parseParticipant(data as Record<string, unknown>);
}

export async function promoteClassroomParticipant(
  env: Env,
  input: {
    classroom_id: number;
    student_id: number;
    user_id: number;
  },
): Promise<ClassroomParticipantRow> {
  const classroom = await getClassroom(env, input.classroom_id);
  if (!classroom || classroom.owner_id !== input.user_id) {
    throw new Error("Only the classroom owner can promote moderators");
  }

  const supabase = getSupabaseClient(env);
  const { data: studentData, error: studentError } = await supabase
    .from("classroom_students")
    .select("*")
    .eq("id", input.student_id)
    .eq("classroom_id", input.classroom_id)
    .maybeSingle();
  if (studentError) {
    throw new Error(studentError.message);
  }
  if (!studentData) {
    throw new Error("Invite not found");
  }

  const student = parseParticipant(studentData as Record<string, unknown>);
  if (student.status !== "active") {
    throw new Error("The participant must accept the invite first");
  }
  if (student.student_user_id === null) {
    throw new Error("The participant must be linked to a user account");
  }

  const subscription = await getOrCreateSubscription(env, student.student_user_id);
  if (subscription.plan !== "educator") {
    throw new Error("Only educator users can be promoted to moderator");
  }

  const { data, error: updateError } = await supabase
    .from("classroom_students")
    .update({ role: "moderator", updated_at: new Date().toISOString() })
    .eq("id", input.student_id)
    .select("*")
    .single();
  if (updateError || !data) {
    throw new Error(updateError?.message ?? "Failed to promote participant");
  }
  return parseParticipant(data as Record<string, unknown>);
}

export async function listNotifications(env: Env, userId: number): Promise<{ notifications: ClassroomNotificationRow[]; invites: ClassroomInviteRow[] }> {
  return {
    notifications: await getNotifications(env, userId),
    invites: await getPendingInvites(env, userId),
  };
}

export async function markNotificationRead(env: Env, notificationId: number, userId: number): Promise<ClassroomNotificationRow> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("classroom_notifications")
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Notification not found");
  }
  return parseNotification(data as Record<string, unknown>);
}
