import type { Env, GeneratedQuizPayload, QuestionRow, QuizRow } from "../types";

const MAX_GENERATION_ATTEMPTS = 5;
const ENGLISH_ONLY_RULE = "All model output must be in English.";

function normalizeQuestionType(questionType: string): "objective" | "theory" | "german" {
  const normalized = questionType.trim().toLowerCase();

  if (normalized === "multiple_choice" || normalized === "objective") {
    return "objective";
  }

  if (normalized === "theory" || normalized === "german") {
    return normalized;
  }

  throw new Error("Unsupported question type");
}

function normalizeText(value: string): string {
  return value.replace(/\r\n/g, "\n").trim();
}

function extractJson(content: string): string {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error("No JSON object found in model response");
  }
  return match[0];
}

function parseGeneratedPayload(
  content: string,
  questionType: "objective" | "theory" | "german",
): GeneratedQuizPayload {
  let raw: unknown;

  try {
    raw = JSON.parse(content);
  } catch {
    raw = JSON.parse(extractJson(content));
  }

  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid quiz payload from model");
  }

  const payload = raw as Partial<GeneratedQuizPayload> & {
    questions?: Array<Record<string, unknown>>;
  };

  if (typeof payload.title !== "string" || !Array.isArray(payload.questions)) {
    throw new Error("Invalid quiz payload from model");
  }

  const questions = payload.questions.map((question) => {
    const correctAnswer = String(question.correct_answer ?? "").trim();
    const formattedCorrectAnswer =
      questionType === "objective" ? correctAnswer.toUpperCase() : correctAnswer;

    if (questionType === "objective" && !["A", "B", "C", "D"].includes(formattedCorrectAnswer)) {
      throw new Error("Model returned an invalid correct_answer value");
    }

    if (questionType !== "objective" && !formattedCorrectAnswer) {
      throw new Error("Model returned an empty answer key");
    }

    return {
      question_text: normalizeText(String(question.question_text ?? "")),
      option_a: questionType === "objective" ? normalizeText(String(question.option_a ?? "")) : "",
      option_b: questionType === "objective" ? normalizeText(String(question.option_b ?? "")) : "",
      option_c: questionType === "objective" ? normalizeText(String(question.option_c ?? "")) : "",
      option_d: questionType === "objective" ? normalizeText(String(question.option_d ?? "")) : "",
      correct_answer: formattedCorrectAnswer,
      explanation: normalizeText(String(question.explanation ?? "")),
    };
  });

  return {
    title: payload.title.trim(),
    questions,
  };
}

function buildSystemMessage(questionType: "objective" | "theory" | "german", count: number): string {
  if (questionType === "objective") {
    return (
      "You generate structured quiz data for LearnEdge 2.0. Return a single JSON object only. " +
      `${ENGLISH_ONLY_RULE} ` +
      "The JSON must have a title string and a questions array. " +
      `Generate exactly ${count} unique multiple-choice questions. ` +
      "Each question must have question_text, option_a, option_b, option_c, option_d, correct_answer, and explanation. " +
      "correct_answer must be one of A, B, C, or D."
    );
  }

  if (questionType === "theory") {
    return (
      "You generate structured quiz data for LearnEdge 2.0. Return a single JSON object only. " +
      `${ENGLISH_ONLY_RULE} ` +
      "The JSON must have a title string and a questions array. " +
      `Generate exactly ${count} unique theory questions that require short written answers. ` +
      "Each question must have question_text, option_a, option_b, option_c, option_d, correct_answer, and explanation. " +
      "Leave option_a, option_b, option_c, and option_d as empty strings. " +
      "correct_answer must be a clear model answer or marking rubric that can be used to judge semantic equivalence."
    );
  }

  return (
    "You generate structured quiz data for LearnEdge 2.0. Return a single JSON object only. " +
    `${ENGLISH_ONLY_RULE} ` +
    "The JSON must have a title string and a questions array. " +
    `Generate exactly ${count} unique German fill-in-the-gap questions. ` +
    "Each question must have question_text, option_a, option_b, option_c, option_d, correct_answer, and explanation. " +
    "Leave option_a, option_b, option_c, and option_d as empty strings. " +
    "Each question_text must include a blank such as ___ or _____, and correct_answer must contain the expected word or phrase plus any acceptable alternatives separated by |."
  );
}

function buildUserMessage(
  prompt: string,
  context: string | undefined,
  difficulty: string,
  count: number,
  questionType: string,
  excludedQuestions: string[],
): string {
  const lines = [
    `Topic: ${prompt}`,
    ...(context ? [`Reference document:\n${context}`] : []),
    `Difficulty: ${difficulty}`,
    `Question count: ${count}`,
    `Question type: ${questionType}`,
    "Create high-quality questions with distinct phrasing and avoid duplicates.",
  ];

  if (excludedQuestions.length > 0) {
    lines.push("Do not repeat these previously generated questions:");
    lines.push(...excludedQuestions.map((question) => `- ${question}`));
  }

  return lines.join("\n");
}

function postProcessQuestions(
  payload: GeneratedQuizPayload,
  questionType: "objective" | "theory" | "german",
): GeneratedQuizPayload {
  for (const question of payload.questions) {
    if (questionType === "objective") {
      if (!["A", "B", "C", "D"].includes(question.correct_answer)) {
        throw new Error("Model returned an invalid correct_answer value");
      }
    }
  }

  return payload;
}

function uniqueQuestions(existing: string[], questions: GeneratedQuizPayload["questions"]): GeneratedQuizPayload["questions"] {
  const seen = new Set(existing.map((item) => normalizeText(item).toLowerCase()));
  const unique: GeneratedQuizPayload["questions"] = [];

  for (const question of questions) {
    const key = normalizeText(question.question_text).toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(question);
  }

  return unique;
}

async function generateQuizBatch(
  env: Pick<
    Env,
    | "OPENROUTER_API_KEY"
    | "OPENROUTER_BASE_URL"
    | "OPENROUTER_MODEL"
    | "OPENROUTER_HTTP_REFERER"
    | "OPENROUTER_APP_TITLE"
  >,
  input: {
    prompt: string;
    context?: string;
    difficulty: string;
    count: number;
    questionType: "objective" | "theory" | "german";
    excludedQuestions: string[];
  },
): Promise<GeneratedQuizPayload> {
  const baseUrl = (env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/+$/g, "");
  const model = env.OPENROUTER_MODEL ?? "nvidia/nemotron-nano-9b-v2:free";
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      ...(env.OPENROUTER_HTTP_REFERER ? { "HTTP-Referer": env.OPENROUTER_HTTP_REFERER } : {}),
      ...(env.OPENROUTER_APP_TITLE ? { "X-Title": env.OPENROUTER_APP_TITLE } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: buildSystemMessage(input.questionType, input.count) },
        {
          role: "user",
          content: buildUserMessage(
            input.prompt,
            input.context,
            input.difficulty,
            input.count,
            input.questionType,
            input.excludedQuestions,
          ),
        },
      ],
      temperature: 0.7,
    }),
  });

  const data = (await response.json().catch(() => null)) as
    | {
        choices?: Array<{
          message?: {
            content?: string | null;
          };
        }>;
        error?: {
          message?: string;
        };
        message?: string;
      }
    | null;

  if (!response.ok) {
    throw new Error(data?.error?.message ?? data?.message ?? "OpenRouter request failed");
  }

  const content = data?.choices?.[0]?.message?.content ?? "{}";
  return postProcessQuestions(parseGeneratedPayload(content, input.questionType), input.questionType);
}

export async function generateQuizPayload(
  env: Pick<
    Env,
    | "OPENROUTER_API_KEY"
    | "OPENROUTER_BASE_URL"
    | "OPENROUTER_MODEL"
    | "OPENROUTER_HTTP_REFERER"
    | "OPENROUTER_APP_TITLE"
  >,
  input: {
    prompt: string;
    context?: string;
    difficulty: string;
    numberOfQuestions: number;
    questionType: string;
  },
): Promise<GeneratedQuizPayload> {
  if (!env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is not set in the environment");
  }

  const normalizedQuestionType = normalizeQuestionType(input.questionType);
  const collectedQuestions: GeneratedQuizPayload["questions"] = [];
  let title = "";

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS && collectedQuestions.length < input.numberOfQuestions; attempt += 1) {
    const remaining = input.numberOfQuestions - collectedQuestions.length;
    const batch = await generateQuizBatch(env, {
      prompt: input.prompt,
      context: input.context,
      difficulty: input.difficulty,
      count: remaining,
      questionType: normalizedQuestionType,
      excludedQuestions: collectedQuestions.map((question) => question.question_text),
    });

    if (!title) {
      title = batch.title;
    }

    const additions = uniqueQuestions(
      collectedQuestions.map((question) => question.question_text),
      batch.questions,
    );
    collectedQuestions.push(...additions.slice(0, remaining));
  }

  if (collectedQuestions.length < input.numberOfQuestions) {
    throw new Error("Model could not generate the requested number of unique questions");
  }

  return {
    title: title || `${input.prompt} Quiz`,
    questions: collectedQuestions.slice(0, input.numberOfQuestions),
  };
}

type GradedQuestionResult = {
  question_id: number;
  is_correct: boolean;
  feedback: string;
};

function normalizeAnswer(answer: string): string {
  return answer.trim().toUpperCase();
}

function normalizeSemanticAnswer(answer: string): string {
  return answer.replace(/\r\n/g, "\n").replace(/\s+/g, " ").trim().toLowerCase();
}

function localOpenEndedGrade(question: QuestionRow, userAnswer: string): GradedQuestionResult {
  const expectedAnswers = question.correct_answer
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);
  const normalizedUser = normalizeSemanticAnswer(userAnswer);

  if (!normalizedUser) {
    return {
      question_id: question.id,
      is_correct: false,
      feedback: "No answer was provided.",
    };
  }

  const accepted = expectedAnswers.some((expected) => {
    const normalizedExpected = normalizeSemanticAnswer(expected);
    return (
      normalizedUser === normalizedExpected ||
      normalizedUser.includes(normalizedExpected) ||
      normalizedExpected.includes(normalizedUser)
    );
  });

  return {
    question_id: question.id,
    is_correct: accepted,
    feedback: accepted
      ? "Matched an accepted answer."
      : "The answer did not match the expected response.",
  };
}

function parseGradedPayload(content: string): { results: GradedQuestionResult[] } {
  let raw: unknown;

  try {
    raw = JSON.parse(content);
  } catch {
    raw = JSON.parse(extractJson(content));
  }

  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid grading payload from model");
  }

  const payload = raw as { results?: Array<Record<string, unknown>> };
  if (!Array.isArray(payload.results)) {
    throw new Error("Invalid grading payload from model");
  }

  return {
    results: payload.results.map((result) => ({
      question_id: Number(result.question_id),
      is_correct: Boolean(result.is_correct),
      feedback: String(result.feedback ?? "").trim(),
    })),
  };
}

export async function gradeQuizAnswers(
  env: Pick<
    Env,
    | "OPENROUTER_API_KEY"
    | "OPENROUTER_BASE_URL"
    | "OPENROUTER_MODEL"
    | "OPENROUTER_HTTP_REFERER"
    | "OPENROUTER_APP_TITLE"
  >,
  input: {
    quiz: QuizRow;
    questions: QuestionRow[];
    submittedAnswers: Array<{ question_id: number; user_answer: string }>;
  },
): Promise<{ score: number; results: Array<{ question: QuestionRow; user_answer: string; is_correct: boolean; feedback: string }> }> {
  if (!env.OPENROUTER_API_KEY) {
    throw new Error("OPENROUTER_API_KEY is not set in the environment");
  }

  const normalizedQuestionType = normalizeQuestionType(input.quiz.question_type);
  if (normalizedQuestionType === "objective") {
    let score = 0;
    const answersByQuestionId = new Map<number, string>();
    for (const answer of input.submittedAnswers) {
      answersByQuestionId.set(answer.question_id, answer.user_answer);
    }

    const results = input.questions.map((question) => {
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
  }

  const answersByQuestionId = new Map<number, string>();
  for (const answer of input.submittedAnswers) {
    answersByQuestionId.set(answer.question_id, answer.user_answer);
  }

  const userMessage = JSON.stringify(
    {
      quiz_title: input.quiz.title,
      quiz_prompt: input.quiz.prompt,
      question_type: normalizedQuestionType,
      questions: input.questions.map((question) => ({
        question_id: question.id,
        question_text: question.question_text,
        expected_answer: question.correct_answer,
        user_answer: answersByQuestionId.get(question.id) ?? "",
        explanation: question.explanation,
      })),
    },
    null,
    2,
  );

  const systemMessage =
    "You are a careful quiz grader for LearnEdge 2.0. Return a single JSON object only with a results array. " +
    `${ENGLISH_ONLY_RULE} ` +
    "Each result must contain question_id, is_correct, and feedback. " +
    "For theory questions, accept semantically equivalent wording even if the phrasing differs. " +
    "For German fill-in-the-gap questions, accept any grammatically correct or synonymous answer that fits the blank. " +
    "If two or more answers fit, mark the answer correct. Use the provided expected answer as a rubric, not as a brittle literal match.";

  const baseUrl = (env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1").replace(/\/+$/g, "");
  const model = env.OPENROUTER_MODEL ?? "nvidia/nemotron-nano-9b-v2:free";
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      ...(env.OPENROUTER_HTTP_REFERER ? { "HTTP-Referer": env.OPENROUTER_HTTP_REFERER } : {}),
      ...(env.OPENROUTER_APP_TITLE ? { "X-Title": env.OPENROUTER_APP_TITLE } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemMessage },
        { role: "user", content: userMessage },
      ],
      temperature: 0.1,
    }),
  });

  const data = (await response.json().catch(() => null)) as
    | {
        choices?: Array<{
          message?: {
            content?: string | null;
          };
        }>;
        error?: {
          message?: string;
        };
        message?: string;
      }
    | null;

  if (!response.ok) {
    throw new Error(data?.error?.message ?? data?.message ?? "OpenRouter grading request failed");
  }

  const content = data?.choices?.[0]?.message?.content ?? "{}";
  const payload = parseGradedPayload(content);
  const resultsByQuestionId = new Map(payload.results.map((result) => [result.question_id, result]));

  let score = 0;
  const results = input.questions.map((question) => {
    const userAnswer = answersByQuestionId.get(question.id) ?? "";
    const aiResult = resultsByQuestionId.get(question.id);
    const fallback = localOpenEndedGrade(question, userAnswer);
    const isCorrect = aiResult?.is_correct ?? fallback.is_correct;
    const feedback = (aiResult?.feedback ?? fallback.feedback).trim() || "AI grading completed.";

    if (isCorrect) {
      score += 1;
    }

    return {
      question,
      user_answer: userAnswer,
      is_correct: isCorrect,
      feedback,
    };
  });

  return { score, results };
}
