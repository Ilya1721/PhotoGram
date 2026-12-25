# PhotoGram

A photo-sharing web app built with Next.js, TypeScript, and Supabase. It includes email/password authentication, a public photo feed, image uploads, likes, comments, public profiles with free subscriptions, and real-time direct messages.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key.
3. Run `npm run dev` and open `http://localhost:3000`.

The database schema, Row Level Security policies, Storage policies, and function permissions are managed in `supabase/migrations/` and applied to the configured PhotoGram Supabase project. Conversation data is only visible to its participants, and message inserts are restricted to the authenticated sender.

The signup flow saves the profile details and interests collected during registration. Apply all migrations, including the latest signup-profile migration, before testing this flow.

For email confirmation and password recovery links, add the local app URL and the Vercel deployment URL to the Supabase project's allowed Auth redirect URLs.

## Production

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the Vercel project's Production, Preview, and Development environments. The publishable key is intended for browser use; never expose a Supabase service-role key in client code.
