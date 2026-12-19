export interface AiMarkdownDocument {
  name: string;
  blob: Blob;
}

export interface AiMarkdownConversionResult {
  id: string;
  name: string;
  format: "markdown" | "error";
  mimetype: string;
  tokens?: number;
  data?: string;
  error?: string;
}

export interface AiMarkdownService {
  toMarkdown(
    files?: AiMarkdownDocument | AiMarkdownDocument[],
    options?: {
      conversionOptions?: {
        pdf?: {
          metadata?: boolean;
        };
        image?: {
          descriptionLanguage?: "en" | "it" | "de" | "es" | "fr" | "pt";
        };
      };
    },
  ): Promise<AiMarkdownConversionResult | AiMarkdownConversionResult[]>;
}

export interface Env {
  APP_NAME?: string;
  ADMIN_EMAIL?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_BASE_URL?: string;
  OPENROUTER_MODEL?: string;
  OPENROUTER_HTTP_REFERER?: string;
  OPENROUTER_APP_TITLE?: string;
  CORS_ORIGINS?: string;
  AI: AiMarkdownService;
}

export interface AuthSignupPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthLoginPayload {
  email: string;
  password: string;
}

export interface QuizGeneratePayload {
  prompt: string;
  difficulty: string;
  number_of_questions: number;
  question_type: string;
  user_id?: number | null;
  personalization_profile_id?: number | null;
}

export interface QuizSubmitPayload {
  user_id?: number | null;
  answers: Array<{
    question_id: number;
    user_answer: string;
  }>;
}

export interface AuthUserResponse {
  id: number;
  name: string;
  email: string;
  plan?: string;
  created_at: string;
}

export interface QuizSummaryResponse {
  id: number;
  title: string;
  prompt: string;
  difficulty: string;
  question_type: string;
  owner_id?: number | null;
  personalization_profile_id?: number | null;
  can_retake?: boolean;
  created_at: string;
}

export interface GeneratedQuestionResponse {
  id: number | null;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string;
}

export interface QuizQuestionResponse {
  id: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
}

export interface QuizAnswerReviewResponse {
  question_id: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
  ai_feedback?: string | null;
}

export interface QuizHistoryItemResponse {
  attempt_id: number;
  quiz_id: number;
  quiz_title: string;
  user_id: number | null;
  score: number;
  total: number;
  created_at: string;
}

export interface SubscriptionRow {
  id: number;
  user_id: number;
  plan: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface PersonalizationProfileRow {
  id: number;
  user_id: number;
  name: string;
  about_you: string;
  question_style: string;
  answer_format: string;
  additional_instructions: string;
  created_at: string;
  updated_at: string;
}

export interface QuizMetadataRow {
  quiz_id: number;
  owner_id: number | null;
  personalization_profile_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface QuizShareRow {
  id: number;
  quiz_id: number;
  owner_id: number;
  classroom_id: number | null;
  token: string;
  share_mode: string;
  created_at: string;
  revoked_at: string | null;
}

export interface ClassroomRow {
  id: number;
  owner_id: number;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface ClassroomStudentRow {
  id: number;
  classroom_id: number;
  student_email: string;
  student_user_id: number | null;
  status: string;
  role: string;
  accepted_at: string | null;
  invited_by_user_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ClassroomQuizRow {
  id: number;
  classroom_id: number;
  quiz_id: number;
  assigned_by_user_id: number;
  created_at: string;
}

export interface ClassroomNotificationRow {
  id: number;
  user_id: number;
  classroom_id: number | null;
  classroom_student_id: number | null;
  quiz_id: number | null;
  actor_user_id: number | null;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClassroomParticipantRow {
  id: number;
  classroom_id: number;
  student_email: string;
  student_user_id: number | null;
  status: string;
  role: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
  plan: string | null;
}

export interface ClassroomInviteRow {
  id: number;
  classroom_id: number;
  classroom_name: string;
  classroom_description: string;
  student_email: string;
  student_user_id: number | null;
  status: string;
  role: string;
  accepted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClassroomTrendItem {
  quiz_id: number;
  quiz_title: string;
  score: number;
  total: number;
  percentage: number;
  created_at: string;
}

export interface ClassroomQuizPerformanceRow {
  quiz_id: number;
  title: string;
  question_type: string;
  assigned_at: string;
  attempts: number;
  average_score: number;
  highest_score: number;
  lowest_score: number;
}

export interface AccountOverviewResponse {
  user: AuthUserResponse;
  subscription: {
    plan: string;
    status: string;
    updated_at: string;
  };
  profiles: PersonalizationProfileRow[];
  classrooms: Array<{
    id: number;
    owner_id: number;
    name: string;
    description: string;
    student_count: number;
    quiz_count: number;
    role: string | null;
    status: string | null;
    created_at: string;
    updated_at: string;
  }>;
  joined_classrooms: Array<{
    id: number;
    owner_id: number;
    name: string;
    description: string;
    student_count: number;
    quiz_count: number;
    role: string | null;
    status: string | null;
    created_at: string;
    updated_at: string;
  }>;
  invites: ClassroomInviteRow[];
  notifications: ClassroomNotificationRow[];
  unread_notification_count: number;
  owned_quizzes: Array<QuizSummaryResponse & { question_count: number }>;
  limits: {
    max_profiles: number;
  };
}

export interface ClassroomPerformanceResponse {
  classroom: {
    id: number;
    owner_id: number;
    name: string;
    description: string;
    student_count: number;
    quiz_count: number;
    role: string | null;
    status: string | null;
    created_at: string;
    updated_at: string;
  };
  participants: ClassroomParticipantRow[];
  quizzes: ClassroomQuizPerformanceRow[];
  trend: ClassroomTrendItem[];
  selected_student: ClassroomParticipantRow | null;
  is_moderator: boolean;
}

export interface AnalyticsEventPayload {
  event_name: string;
  user_id?: number | null;
  user_email?: string | null;
  visitor_id: string;
  session_id: string;
  path?: string | null;
  referrer?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface AnalyticsEventResponse {
  ok: boolean;
  event_id: number;
}

export interface AnalyticsTotals {
  events: number;
  unique_visitors: number;
  unique_sessions: number;
  active_users: number;
  page_views: number;
  quiz_generated: number;
  quiz_started: number;
  quiz_submitted: number;
}

export interface AnalyticsDailyActivity {
  date: string;
  events: number;
  unique_visitors: number;
  page_views: number;
  quiz_generated: number;
  quiz_started: number;
  quiz_submitted: number;
}

export interface AnalyticsBreakdownItem {
  event_name: string;
  count: number;
}

export interface AnalyticsTopPageItem {
  path: string;
  count: number;
}

export interface AnalyticsRecentEvent {
  id: number;
  event_name: string;
  user_id: number | null;
  user_email: string | null;
  visitor_id: string;
  session_id: string;
  path: string | null;
  referrer: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AnalyticsStatsResponse {
  window_days: number;
  totals: AnalyticsTotals;
  daily_activity: AnalyticsDailyActivity[];
  event_breakdown: AnalyticsBreakdownItem[];
  top_pages: AnalyticsTopPageItem[];
  recent_events: AnalyticsRecentEvent[];
}

export interface UserRow {
  id: number;
  email: string;
  password: string;
  created_at: string;
}

export interface QuizRow {
  id: number;
  title: string;
  prompt: string;
  difficulty: string;
  question_type: string;
  created_at: string;
}

export interface QuestionRow {
  id: number;
  quiz_id: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string;
}

export interface AttemptRow {
  id: number;
  quiz_id: number;
  user_id: number | null;
  score: number;
  total: number;
  created_at: string;
}

export interface AnswerRow {
  id: number;
  attempt_id: number;
  question_id: number;
  user_answer: string;
  is_correct: boolean;
}

export interface SiteEventRow {
  id: number;
  event_name: string;
  user_id: number | null;
  user_email: string | null;
  visitor_id: string;
  session_id: string;
  path: string | null;
  referrer: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface GeneratedQuestionPayload {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: string;
  explanation: string;
}

export interface GeneratedQuizPayload {
  title: string;
  questions: GeneratedQuestionPayload[];
}
