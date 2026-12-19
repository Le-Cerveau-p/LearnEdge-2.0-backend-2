import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AnswerRow,
  AttemptRow,
  AuthUserResponse,
  Env,
  GeneratedQuestionResponse,
  QuestionRow,
  QuizHistoryItemResponse,
  QuizQuestionResponse,
  QuizRow,
  QuizSummaryResponse,
  UserRow,
} from "./types";
import { buildDisplayName, nowIso, normalizeAnswer, shuffleInPlace } from "./utils/crypto";
import { gradeQuizAnswers } from "./utils/openrouter";

let cachedClient: { url: string; key: string; client: SupabaseClient } | null = null;

function requireSupabaseConfig(env: Env): { url: string; key: string } {
  if (!env.SUPABASE_URL) {
    throw new Error("SUPABASE_URL is not set in the environment");
  }

  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set in the environment");
  }

  return {
    url: env.SUPABASE_URL,
    key: env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export function getSupabaseClient(env: Env): SupabaseClient {
  const config = requireSupabaseConfig(env);

  if (cachedClient && cachedClient.url === config.url && cachedClient.key === config.key) {
    return cachedClient.client;
  }

  const client = createClient(config.url, config.key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  cachedClient = { ...config, client };
  return client;
}

function toNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

function parseUser(row: Record<string, unknown>): UserRow {
  return {
    id: toNumber(row.id),
    email: String(row.email),
    password: String(row.password),
    created_at: String(row.created_at),
  };
}

function parseQuiz(row: Record<string, unknown>): QuizRow {
  return {
    id: toNumber(row.id),
    title: String(row.title),
    prompt: String(row.prompt),
    difficulty: String(row.difficulty),
    question_type: String(row.question_type),
    created_at: String(row.created_at),
  };
}

function parseQuestion(row: Record<string, unknown>): QuestionRow {
  return {
    id: toNumber(row.id),
    quiz_id: toNumber(row.quiz_id),
    question_text: String(row.question_text),
    option_a: String(row.option_a),
    option_b: String(row.option_b),
    option_c: String(row.option_c),
    option_d: String(row.option_d),
    correct_answer: String(row.correct_answer),
    explanation: String(row.explanation),
  };
}

function parseAttempt(row: Record<string, unknown>): AttemptRow {
  return {
    id: toNumber(row.id),
    quiz_id: toNumber(row.quiz_id),
    user_id: row.user_id === null ? null : toNumber(row.user_id),
    score: toNumber(row.score),
    total: toNumber(row.total),
    created_at: String(row.created_at),
  };
}

export async function findUserByEmail(env: Env, email: string): Promise<UserRow | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("users").select("*").eq("email", email).maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? parseUser(data as Record<string, unknown>) : null;
}

export async function createUser(env: Env, email: string, password: string): Promise<UserRow> {
  const supabase = getSupabaseClient(env);
  const createdAt = nowIso();
  const { data, error } = await supabase
    .from("users")
    .insert({
      email,
      password,
      created_at: createdAt,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create user");
  }

  return parseUser(data as Record<string, unknown>);
}

export function serializeUser(user: UserRow, fallbackName?: string | null): AuthUserResponse {
  return {
    id: user.id,
    name: buildDisplayName(user.email, fallbackName),
    email: user.email,
    created_at: user.created_at,
  };
}

export async function createQuiz(
  env: Env,
  input: {
    title: string;
    prompt: string;
    difficulty: string;
    questionType: string;
  },
): Promise<QuizRow> {
  const supabase = getSupabaseClient(env);
  const createdAt = nowIso();
  const { data, error } = await supabase
    .from("quizzes")
    .insert({
      title: input.title,
      prompt: input.prompt,
      difficulty: input.difficulty,
      question_type: input.questionType,
      created_at: createdAt,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create quiz");
  }

  return parseQuiz(data as Record<string, unknown>);
}

export async function createQuestion(
  env: Env,
  quizId: number,
  input: {
    question_text: string;
    option_a: string;
    option_b: string;
    option_c: string;
    option_d: string;
    correct_answer: string;
    explanation: string;
  },
): Promise<QuestionRow> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase
    .from("questions")
    .insert({
      quiz_id: quizId,
      question_text: input.question_text,
      option_a: input.option_a,
      option_b: input.option_b,
      option_c: input.option_c,
      option_d: input.option_d,
      correct_answer: input.correct_answer,
      explanation: input.explanation,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create question");
  }

  return parseQuestion(data as Record<string, unknown>);
}

export async function getQuizById(env: Env, quizId: number): Promise<QuizRow | null> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("quizzes").select("*").eq("id", quizId).maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? parseQuiz(data as Record<string, unknown>) : null;
}

export async function getQuestionsByQuizId(env: Env, quizId: number): Promise<QuestionRow[]> {
  const supabase = getSupabaseClient(env);
  const { data, error } = await supabase.from("questions").select("*").eq("quiz_id", quizId).order("id", {
    ascending: true,
  });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => parseQuestion(row as Record<string, unknown>));
}

export async function getQuizDetail(
  env: Env,
  quizId: number,
): Promise<{ quiz: QuizSummaryResponse; questions: QuizQuestionResponse[] } | null> {
  const quiz = await getQuizById(env, quizId);
  if (!quiz) {
    return null;
  }

  const questions = shuffleInPlace(await getQuestionsByQuizId(env, quizId));
  return {
    quiz,
    questions: questions.map((question) => ({
      id: question.id,
      question_text: question.question_text,
      option_a: question.option_a,
      option_b: question.option_b,
      option_c: question.option_c,
      option_d: question.option_d,
    })),
  };
}

export async function scoreQuiz(
  env: Env,
  quizId: number,
  userId: number | null | undefined,
  submittedAnswers: Array<{ question_id: number; user_answer: string }>,
): Promise<{
  attempt: AttemptRow;
  results: Array<{
    question: QuestionRow;
    user_answer: string;
    is_correct: boolean;
    feedback: string;
  }>;
}> {
  const supabase = getSupabaseClient(env);
  const quiz = await getQuizById(env, quizId);
  if (!quiz) {
    throw new Error("Quiz not found");
  }

  const questions = await getQuestionsByQuizId(env, quizId);
  const normalizedQuestionType = quiz.question_type.trim().toLowerCase();
  const graded =
    normalizedQuestionType === "objective" || normalizedQuestionType === "multiple_choice"
      ? (() => {
          const answersByQuestionId = new Map<number, string>();
          for (const answer of submittedAnswers) {
            answersByQuestionId.set(answer.question_id, answer.user_answer);
          }

          let score = 0;
          const results = questions.map((question) => {
            const userAnswer = normalizeAnswer(answersByQuestionId.get(question.id) ?? "");
            const isCorrect = userAnswer === normalizeAnswer(question.correct_answer);
            if (isCorrect) {
              score += 1;
            }

            return {
              question,
              user_answer: userAnswer,
              is_correct: isCorrect,
              feedback: isCorrect ? "Correct answer." : "Incorrect answer.",
            };
          });

          return { score, results };
        })()
      : await gradeQuizAnswers(env, {
          quiz,
          questions,
          submittedAnswers,
        });

  const createdAt = nowIso();
  const { data: attemptData, error: attemptError } = await supabase
    .from("attempts")
    .insert({
      quiz_id: quizId,
      user_id: userId ?? null,
      score: graded.score,
      total: questions.length,
      created_at: createdAt,
    })
    .select("*")
    .single();

  if (attemptError || !attemptData) {
    throw new Error(attemptError?.message ?? "Failed to create attempt");
  }

  const attempt = parseAttempt(attemptData as Record<string, unknown>);

  const answerRows: Array<Omit<AnswerRow, "id">> = graded.results.map((result) => ({
    attempt_id: attempt.id,
    question_id: result.question.id,
    user_answer: result.user_answer,
    is_correct: result.is_correct,
  }));

  const { error: answersError } = await supabase.from("answers").insert(answerRows);
  if (answersError) {
    throw new Error(answersError.message);
  }

  return { attempt, results: graded.results };
}

export async function getHistory(
  env: Env,
  userId?: number | null,
): Promise<QuizHistoryItemResponse[]> {
  const supabase = getSupabaseClient(env);
  let query = supabase
    .from("attempts")
    .select("id, quiz_id, user_id, score, total, created_at")
    .order("created_at", { ascending: false });

  if (typeof userId === "number") {
    query = query.eq("user_id", userId);
  }

  const { data: attempts, error: attemptsError } = await query;
  if (attemptsError) {
    throw new Error(attemptsError.message);
  }

  const attemptRows = (attempts ?? []).map((row) => parseAttempt(row as Record<string, unknown>));
  if (attemptRows.length === 0) {
    return [];
  }

  const quizIds = [...new Set(attemptRows.map((row) => row.quiz_id))];
  const { data: quizzes, error: quizzesError } = await supabase
    .from("quizzes")
    .select("id, title")
    .in("id", quizIds);

  if (quizzesError) {
    throw new Error(quizzesError.message);
  }

  const quizTitleById = new Map<number, string>();
  for (const quiz of quizzes ?? []) {
    const row = quiz as Record<string, unknown>;
    quizTitleById.set(toNumber(row.id), String(row.title));
  }

  return attemptRows.map((attempt) => ({
    attempt_id: attempt.id,
    quiz_id: attempt.quiz_id,
    quiz_title: quizTitleById.get(attempt.quiz_id) ?? "Untitled quiz",
    user_id: attempt.user_id,
    score: attempt.score,
    total: attempt.total,
    created_at: attempt.created_at,
  }));
}
