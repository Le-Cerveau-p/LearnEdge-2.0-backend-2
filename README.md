# LearnEdge 2.0 — Cloudflare API

The edge-deployed backend for LearnEdge 2.0, an AI-assisted learning and quiz platform. It is a Hono API running on Cloudflare Workers, backed by Supabase Postgres and OpenRouter-compatible AI services.

## API capabilities

- Health checks, signup, and login
- AI-assisted quiz generation
- Quiz retrieval, submission, and history
- Analytics, premium helpers, and document extraction

## Stack

Cloudflare Workers · TypeScript · Hono · Supabase · PostgreSQL · OpenRouter · Wrangler

## Run locally

```bash
npm install
npm run dev
```

Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `OPENROUTER_API_KEY` plus application and CORS settings through Wrangler. Initialize the database with [`supabase_schema.sql`](./supabase_schema.sql).

```bash
npm run check
npm run deploy
```

Keep the Supabase service-role key server-side; never expose it to the frontend.
