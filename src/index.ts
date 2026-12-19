import { Hono, type Context } from "hono";
import type {
  Env,
  AuthLoginPayload,
  AuthSignupPayload,
  AnalyticsEventPayload,
  GeneratedQuestionResponse,
  QuizGeneratePayload,
  QuizSubmitPayload,
} from "./types";
import {
  createQuestion,
  createQuiz,
  createUser,
  findUserByEmail,
  getHistory,
  getQuizDetail,
  scoreQuiz,
} from "./db";
import {
  addClassroomStudent,
  assignQuizToClassroom,
  acceptClassroomInvite,
  createClassroom,
  createPersonalizationProfile,
  createQuizShare,
  deletePersonalizationProfile,
  canAccessQuiz,
  ensureUserSubscription,
  getAccountOverview,
  getClassroomPerformance,
  getEditableQuiz,
  getPersonalizationProfileById,
  getQuizMetadata,
  getQuizShareByToken,
  listNotifications,
  markNotificationRead,
  promoteClassroomParticipant,
  quizCanRetake,
  serializeUserWithPlan,
  updatePersonalizationProfile,
  updateQuizAndQuestions,
  updateUserSubscription,
  upsertQuizMetadata,
} from "./premium";
import { getAdminAnalyticsStats, logAnalyticsEvent } from "./analytics";
import { extractDocumentText } from "./utils/document";
import { generateQuizPayload } from "./utils/openrouter";
import { hashPassword, verifyPassword } from "./utils/crypto";

const app = new Hono<{ Bindings: Env }>();

function getAllowedOrigins(env: Env): string[] {
  const raw = env.CORS_ORIGINS ?? "http://localhost:5173,http://127.0.0.1:5173";
  return Array.from(
    new Set([
      ...raw
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
      "https://learn-edge-20.vercel.app",
    ]),
  );
}

function isMultipartRequest(request: Request): boolean {
  const contentType = request.headers.get("content-type") ?? "";
  return contentType.toLowerCase().includes("multipart/form-data");
}

function trimDocumentText(text: string, maxLength = 12000): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}\n\n[truncated]` : normalized;
}

type QuizGenerationRequest = {
  prompt: string;
  difficulty: string;
  numberOfQuestions: number;
  questionType: string;
  userId: number | null;
  personalizationProfileId: number | null;
  documentName: string | null;
  documentText: string | null;
};

async function readQuizGenerationRequest(c: Context<{ Bindings: Env }>): Promise<QuizGenerationRequest> {
  if (isMultipartRequest(c.req.raw)) {
    const formData = await c.req.formData();
    const prompt = String(formData.get("prompt") ?? "").trim();
    const difficulty = String(formData.get("difficulty") ?? "medium").trim();
    const numberOfQuestions = Number(formData.get("number_of_questions") ?? 5);
    const questionType = String(formData.get("question_type") ?? "objective").trim();
    const userIdValue = formData.get("user_id");
    const userId =
      userIdValue === null || userIdValue === ""
        ? null
        : Number(userIdValue);
    const personalizationProfileValue = formData.get("personalization_profile_id");
    const personalizationProfileId =
      personalizationProfileValue === null || personalizationProfileValue === ""
        ? null
        : Number(personalizationProfileValue);
    const file = formData.get("document");

    let documentName: string | null = null;
    let documentText: string | null = null;

    if (file instanceof File && file.size > 0) {
      documentName = file.name;
      documentText = trimDocumentText(await extractDocumentText(c.env, file));
    }

    return {
      prompt,
      difficulty,
      numberOfQuestions,
      questionType,
      userId: Number.isFinite(userId) ? userId : null,
      personalizationProfileId: Number.isFinite(personalizationProfileId) ? personalizationProfileId : null,
      documentName,
      documentText,
    };
  }

  const payload = (await c.req.json()) as QuizGeneratePayload;
  return {
    prompt: payload.prompt,
    difficulty: payload.difficulty,
    numberOfQuestions: Number(payload.number_of_questions),
    questionType: payload.question_type,
    userId: payload.user_id ?? null,
    personalizationProfileId: payload.personalization_profile_id ?? null,
    documentName: null,
    documentText: null,
  };
}

app.use("*", async (c, next) => {
  const origin = c.req.header("Origin");
  const allowedOrigins = getAllowedOrigins(c.env);

  if (origin && (allowedOrigins.includes("*") || allowedOrigins.includes(origin))) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Credentials", "true");
    c.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    c.header("Vary", "Origin");
  }

  if (c.req.method === "OPTIONS") {
    return c.body(null, 204);
  }

  await next();
});

app.onError((err, c) => {
  const message = err instanceof Error ? err.message : "Internal Server Error";
  return c.json({ detail: message }, 500);
});

app.get("/", (c) => c.json({ name: c.env.APP_NAME ?? "LearnEdge 2.0 API", status: "ok" }));

app.get("/health", (c) => c.json({ status: "ok" }));

app.post("/analytics/event", async (c) => {
  const payload = (await c.req.json()) as AnalyticsEventPayload;

  if (!payload.event_name || !payload.visitor_id || !payload.session_id) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const event = await logAnalyticsEvent(c.env, payload);
  return c.json({ ok: true, event_id: event.id }, 201);
});

app.get("/analytics/admin/stats", async (c) => {
  const adminEmail = (c.req.query("admin_email") ?? "").trim().toLowerCase();
  const rangeDays = Number(c.req.query("range_days") ?? 30);
  const configuredAdminEmail = (c.env.ADMIN_EMAIL ?? "admin@learnedge.com").trim().toLowerCase();

  if (!adminEmail || adminEmail !== configuredAdminEmail) {
    return c.json({ detail: "Forbidden" }, 403);
  }

  if (!Number.isFinite(rangeDays) || rangeDays < 1 || rangeDays > 365) {
    return c.json({ detail: "range_days must be between 1 and 365" }, 422);
  }

  const stats = await getAdminAnalyticsStats(c.env, rangeDays);
  return c.json(stats);
});

app.post("/auth/signup", async (c) => {
  const payload = (await c.req.json()) as AuthSignupPayload;

  if (!payload.email || !payload.password || !payload.name) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const existingUser = await findUserByEmail(c.env, payload.email);
  if (existingUser) {
    return c.json({ detail: "Email already registered" }, 400);
  }

  const user = await createUser(c.env, payload.email, await hashPassword(payload.password));
  const subscription = await ensureUserSubscription(c.env, user.id);
  return c.json({ user: serializeUserWithPlan(c.env, user, subscription) }, 201);
});

app.post("/auth/login", async (c) => {
  const payload = (await c.req.json()) as AuthLoginPayload;

  if (!payload.email || !payload.password) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const user = await findUserByEmail(c.env, payload.email);
  if (!user || !(await verifyPassword(payload.password, user.password))) {
    return c.json({ detail: "Invalid email or password" }, 401);
  }

  const subscription = await ensureUserSubscription(c.env, user.id);
  return c.json({ user: serializeUserWithPlan(c.env, user, subscription) });
});

app.get("/account/overview", async (c) => {
  const userId = Number(c.req.query("user_id"));
  if (!Number.isFinite(userId)) {
    return c.json({ detail: "Invalid user_id" }, 422);
  }

  const overview = await getAccountOverview(c.env, userId);
  return c.json(overview);
});

app.put("/account/subscription", async (c) => {
  const payload = (await c.req.json()) as { user_id?: number; plan?: string };
  const userId = payload.user_id ?? null;
  if (userId === null || !Number.isFinite(userId) || !payload.plan) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const subscription = await updateUserSubscription(c.env, userId, payload.plan);
  const overview = await getAccountOverview(c.env, userId);
  return c.json({
    user: overview.user,
    subscription: {
      plan: subscription.plan,
      status: subscription.status,
      updated_at: subscription.updated_at,
    },
  });
});

app.post("/account/profiles", async (c) => {
  const payload = (await c.req.json()) as {
    user_id?: number;
    name?: string;
    about_you?: string;
    question_style?: string;
    answer_format?: string;
    additional_instructions?: string;
  };
  if (
    !Number.isFinite(payload.user_id ?? NaN) ||
    !payload.name ||
    payload.name.trim().length === 0
  ) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const profile = await createPersonalizationProfile(c.env, {
    user_id: payload.user_id!,
    name: payload.name,
    about_you: payload.about_you ?? "",
    question_style: payload.question_style ?? "",
    answer_format: payload.answer_format ?? "",
    additional_instructions: payload.additional_instructions ?? "",
  });

  return c.json({ profile }, 201);
});

app.put("/account/profiles/:profileId", async (c) => {
  const profileId = Number(c.req.param("profileId"));
  const payload = (await c.req.json()) as {
    user_id?: number;
    name?: string;
    about_you?: string;
    question_style?: string;
    answer_format?: string;
    additional_instructions?: string;
  };

  if (!Number.isFinite(profileId) || !Number.isFinite(payload.user_id ?? NaN) || !payload.name) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const profile = await updatePersonalizationProfile(c.env, {
    profile_id: profileId,
    user_id: payload.user_id!,
    name: payload.name,
    about_you: payload.about_you ?? "",
    question_style: payload.question_style ?? "",
    answer_format: payload.answer_format ?? "",
    additional_instructions: payload.additional_instructions ?? "",
  });

  return c.json({ profile });
});

app.delete("/account/profiles/:profileId", async (c) => {
  const profileId = Number(c.req.param("profileId"));
  const userId = Number(c.req.query("user_id"));
  if (!Number.isFinite(profileId) || !Number.isFinite(userId)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  await deletePersonalizationProfile(c.env, profileId, userId);
  return c.json({ ok: true });
});

app.post("/account/classrooms", async (c) => {
  const payload = (await c.req.json()) as { user_id?: number; name?: string; description?: string };
  if (!Number.isFinite(payload.user_id ?? NaN) || !payload.name || payload.name.trim().length === 0) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const classroom = await createClassroom(c.env, {
    user_id: payload.user_id!,
    name: payload.name,
    description: payload.description ?? "",
  });

  return c.json({ classroom }, 201);
});

app.post("/account/classrooms/:classroomId/students", async (c) => {
  const classroomId = Number(c.req.param("classroomId"));
  const payload = (await c.req.json()) as { owner_id?: number; email?: string };
  if (!Number.isFinite(classroomId) || !Number.isFinite(payload.owner_id ?? NaN) || !payload.email) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const student = await addClassroomStudent(c.env, {
    classroom_id: classroomId,
    owner_id: payload.owner_id!,
    email: payload.email,
  });

  return c.json({ student }, 201);
});

app.post("/account/classrooms/:classroomId/quizzes", async (c) => {
  const classroomId = Number(c.req.param("classroomId"));
  const payload = (await c.req.json()) as { user_id?: number; quiz_id?: number };
  if (!Number.isFinite(classroomId) || !Number.isFinite(payload.user_id ?? NaN) || !Number.isFinite(payload.quiz_id ?? NaN)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const assignment = await assignQuizToClassroom(c.env, {
    classroom_id: classroomId,
    user_id: payload.user_id!,
    quiz_id: payload.quiz_id!,
  });

  return c.json({ assignment }, 201);
});

app.get("/account/classrooms/:classroomId/performance", async (c) => {
  const classroomId = Number(c.req.param("classroomId"));
  const userId = Number(c.req.query("user_id"));
  const rawStudentUserId = c.req.query("student_user_id");
  const studentUserId = rawStudentUserId === undefined || rawStudentUserId === "" ? null : Number(rawStudentUserId);
  if (!Number.isFinite(classroomId) || !Number.isFinite(userId) || (rawStudentUserId !== undefined && !Number.isFinite(studentUserId))) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const performance = await getClassroomPerformance(c.env, {
    classroom_id: classroomId,
    user_id: userId,
    student_user_id: studentUserId,
  });

  return c.json(performance);
});

app.get("/account/notifications", async (c) => {
  const userId = Number(c.req.query("user_id"));
  if (!Number.isFinite(userId)) {
    return c.json({ detail: "Invalid user_id" }, 422);
  }

  const notifications = await listNotifications(c.env, userId);
  return c.json(notifications);
});

app.post("/account/notifications/:notificationId/read", async (c) => {
  const notificationId = Number(c.req.param("notificationId"));
  const payload = (await c.req.json()) as { user_id?: number };
  if (!Number.isFinite(notificationId) || !Number.isFinite(payload.user_id ?? NaN)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const notification = await markNotificationRead(c.env, notificationId, payload.user_id!);
  return c.json({ notification });
});

app.post("/account/classroom-invites/:studentId/accept", async (c) => {
  const studentId = Number(c.req.param("studentId"));
  const payload = (await c.req.json()) as { user_id?: number };
  if (!Number.isFinite(studentId) || !Number.isFinite(payload.user_id ?? NaN)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const student = await acceptClassroomInvite(c.env, {
    student_id: studentId,
    user_id: payload.user_id!,
  });
  return c.json({ student });
});

app.post("/account/classrooms/:classroomId/participants/:studentId/promote", async (c) => {
  const classroomId = Number(c.req.param("classroomId"));
  const studentId = Number(c.req.param("studentId"));
  const payload = (await c.req.json()) as { user_id?: number };
  if (!Number.isFinite(classroomId) || !Number.isFinite(studentId) || !Number.isFinite(payload.user_id ?? NaN)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const student = await promoteClassroomParticipant(c.env, {
    classroom_id: classroomId,
    student_id: studentId,
    user_id: payload.user_id!,
  });
  return c.json({ student });
});

app.post("/quiz/generate", async (c) => {
  const payload = await readQuizGenerationRequest(c);

  if (!payload.prompt || !payload.difficulty || !payload.questionType) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  if (!Number.isFinite(payload.numberOfQuestions) || payload.numberOfQuestions < 1 || payload.numberOfQuestions > 20) {
    return c.json({ detail: "number_of_questions must be between 1 and 20" }, 422);
  }

  let personalizationContext: string | undefined;
  if (payload.personalizationProfileId !== null) {
    if (payload.userId === null) {
      return c.json({ detail: "Sign in to use personalization profiles" }, 403);
    }

    const profile = await getPersonalizationProfileById(c.env, payload.personalizationProfileId, payload.userId);
    if (!profile) {
      return c.json({ detail: "Personalization profile not found" }, 404);
    }

    const subscription = await ensureUserSubscription(c.env, payload.userId);
    if (!["pro", "educator"].includes(subscription.plan)) {
      return c.json({ detail: "Upgrade to Pro to use personalization profiles" }, 403);
    }

    personalizationContext = [
      `Learner profile name: ${profile.name}`,
      profile.about_you ? `About the learner: ${profile.about_you}` : "",
      profile.question_style ? `Preferred question style: ${profile.question_style}` : "",
      profile.answer_format ? `Preferred answer format: ${profile.answer_format}` : "",
      profile.additional_instructions ? `Additional instructions: ${profile.additional_instructions}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  const contextParts: string[] = [];
  if (personalizationContext) {
    contextParts.push(`Personalization profile:\n${personalizationContext}`);
  }
  if (payload.documentText) {
    contextParts.push(
      `Reference document${payload.documentName ? ` (${payload.documentName})` : ""}:\n${payload.documentText}`,
    );
  }

  const generated = await generateQuizPayload(c.env, {
    prompt: payload.prompt,
    context: contextParts.length ? contextParts.join("\n\n") : undefined,
    difficulty: payload.difficulty,
    numberOfQuestions: payload.numberOfQuestions,
    questionType: payload.questionType,
  });

  const quiz = await createQuiz(c.env, {
    title: generated.title,
    prompt: payload.prompt,
    difficulty: payload.difficulty,
    questionType: payload.questionType,
  });

  await upsertQuizMetadata(c.env, {
    quiz_id: quiz.id,
    owner_id: payload.userId,
    personalization_profile_id: payload.personalizationProfileId,
  });

  const createdQuestions: GeneratedQuestionResponse[] = [];
  for (const questionData of generated.questions) {
    const question = await createQuestion(c.env, quiz.id, questionData);
    createdQuestions.push({
      id: question.id,
      question_text: question.question_text,
      option_a: question.option_a,
      option_b: question.option_b,
      option_c: question.option_c,
      option_d: question.option_d,
      correct_answer: question.correct_answer,
      explanation: question.explanation,
    });
  }

  return c.json({
    quiz,
    questions: createdQuestions,
  }, 201);
});

app.get("/quiz/history", async (c) => {
  const rawUserId = c.req.query("user_id");
  const userId = rawUserId === undefined ? undefined : Number(rawUserId);

  if (rawUserId !== undefined && !Number.isFinite(userId)) {
    return c.json({ detail: "Invalid user_id" }, 422);
  }

  const items = await getHistory(c.env, userId);
  return c.json({ items });
});

app.get("/quiz/share/:token", async (c) => {
  const token = c.req.param("token");
  const rawUserId = c.req.query("user_id");
  const userId = rawUserId === undefined ? undefined : Number(rawUserId);

  if (rawUserId !== undefined && !Number.isFinite(userId)) {
    return c.json({ detail: "Invalid user_id" }, 422);
  }

  const detail = await getQuizShareByToken(c.env, token, userId ?? null);
  return c.json(detail);
});

app.get("/quiz/:quizId/edit", async (c) => {
  const quizId = Number(c.req.param("quizId"));
  const userId = Number(c.req.query("user_id"));

  if (!Number.isFinite(quizId) || !Number.isFinite(userId)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const detail = await getEditableQuiz(c.env, quizId, userId);
  return c.json(detail);
});

app.put("/quiz/:quizId", async (c) => {
  const quizId = Number(c.req.param("quizId"));
  const payload = (await c.req.json()) as {
    user_id?: number;
    title?: string;
    prompt?: string;
    difficulty?: string;
    question_type?: string;
    personalization_profile_id?: number | null;
    questions?: Array<Record<string, unknown>>;
  };

  if (
    !Number.isFinite(quizId) ||
    !Number.isFinite(payload.user_id ?? NaN) ||
    !payload.title ||
    !payload.prompt ||
    !payload.difficulty ||
    !payload.question_type ||
    !Array.isArray(payload.questions)
  ) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const detail = await updateQuizAndQuestions(c.env, {
    quiz_id: quizId,
    user_id: payload.user_id!,
    title: payload.title,
    prompt: payload.prompt,
    difficulty: payload.difficulty,
    question_type: payload.question_type,
    personalization_profile_id: payload.personalization_profile_id ?? null,
    questions: payload.questions,
  });

  return c.json(detail);
});

app.post("/quiz/:quizId/share", async (c) => {
  const quizId = Number(c.req.param("quizId"));
  const payload = (await c.req.json()) as { user_id?: number };

  if (!Number.isFinite(quizId) || !Number.isFinite(payload.user_id ?? NaN)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const metadata = await getQuizMetadata(c.env, quizId);
  if (!metadata || metadata.owner_id !== payload.user_id) {
    return c.json({ detail: "You can only share quizzes you own" }, 403);
  }

  const subscription = await ensureUserSubscription(c.env, payload.user_id!);
  if (!["pro", "educator"].includes(subscription.plan)) {
    return c.json({ detail: "Upgrade to Pro to share quizzes" }, 403);
  }

  const share = await createQuizShare(c.env, {
    quiz_id: quizId,
    owner_id: payload.user_id!,
    share_mode: "public",
  });

  return c.json({
    share: {
      token: share.token,
      share_mode: share.share_mode,
      share_url: `/share/${share.token}`,
      quiz_id: share.quiz_id,
      created_at: share.created_at,
    },
  });
});

app.get("/quiz/:quizId", async (c) => {
  const quizId = Number(c.req.param("quizId"));
  const rawUserId = c.req.query("user_id");
  const userId = rawUserId === undefined ? undefined : Number(rawUserId);

  if (!Number.isFinite(quizId)) {
    return c.json({ detail: "Quiz not found" }, 404);
  }

  if (rawUserId !== undefined && !Number.isFinite(userId)) {
    return c.json({ detail: "Invalid user_id" }, 422);
  }

  const detail = await getQuizDetail(c.env, quizId);
  if (!detail) {
    return c.json({ detail: "Quiz not found" }, 404);
  }

  const accessible = await canAccessQuiz(c.env, quizId, userId ?? null);
  if (!accessible) {
    return c.json({ detail: "You do not have access to this classroom quiz" }, 403);
  }

  const metadata = await getQuizMetadata(c.env, quizId);
  const canRetake = await quizCanRetake(c.env, quizId, userId ?? null);

  return c.json({
    quiz: {
      ...detail.quiz,
      owner_id: metadata?.owner_id ?? null,
      personalization_profile_id: metadata?.personalization_profile_id ?? null,
      can_retake: canRetake,
    },
    questions: detail.questions,
  });
});

app.post("/quiz/:quizId/submit", async (c) => {
  const quizId = Number(c.req.param("quizId"));
  const payload = (await c.req.json()) as QuizSubmitPayload;

  if (!Number.isFinite(quizId)) {
    return c.json({ detail: "Quiz not found" }, 404);
  }

  if (!payload.answers || !Array.isArray(payload.answers)) {
    return c.json({ detail: "Invalid request body" }, 422);
  }

  const accessible = await canAccessQuiz(c.env, quizId, payload.user_id ?? null);
  if (!accessible) {
    return c.json({ detail: "You do not have access to this classroom quiz" }, 403);
  }

  const canRetake = await quizCanRetake(c.env, quizId, payload.user_id ?? null);
  if (!canRetake) {
    if (payload.user_id === null || payload.user_id === undefined) {
      return c.json({ detail: "Sign in to take this classroom quiz" }, 403);
    }
    return c.json({ detail: "This classroom quiz can only be taken once" }, 409);
  }

  const result = await scoreQuiz(c.env, quizId, payload.user_id ?? null, payload.answers);
  const review = result.results.map(({ question, user_answer, is_correct, feedback }) => ({
    question_id: question.id,
    question_text: question.question_text,
    option_a: question.option_a,
    option_b: question.option_b,
    option_c: question.option_c,
    option_d: question.option_d,
    user_answer,
    correct_answer: question.correct_answer,
    is_correct,
    explanation: question.explanation,
    ai_feedback: feedback,
  }));

  return c.json({
    attempt_id: result.attempt.id,
    quiz_id: quizId,
    user_id: result.attempt.user_id,
    score: result.attempt.score,
    total: result.attempt.total,
    correct_answers: result.attempt.score,
    incorrect_answers: result.attempt.total - result.attempt.score,
    results: review,
  });
});

export default app;
