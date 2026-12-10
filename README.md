# psgram

An Instagram-style feed for code puzzles. Post a snippet, hide the expected output, and let everyone else guess what it prints. Run a timed contest and watch submissions and the scoreboard update live.

Built for Supabase Builder Day Seoul 2026.

Live: https://my-supabase-builder-day.vercel.app

## Features

- **Instant start.** Pick a nickname and you are in (Supabase anonymous sign-in).
- **Code puzzles.** Write the puzzle with fenced code blocks, attach a screenshot if you like (Supabase Storage), and set the expected output.
- **Server-side checking.** The answer lives in a table nobody else can read (RLS). Guesses go through a `security definer` RPC, `check_answer`, and other people's guesses are never exposed.
- **Feed.** Likes (double-tap the image), comments, and solve counts update in realtime.
- **Live contests.** A host drafts puzzles that stay hidden by RLS, shares the link, and hits start. Everyone in the lobby gets the puzzles at the same moment, a countdown runs, and the submission feed and scoreboard update through Supabase Realtime. Revealing answers is blocked on the server until the contest ends.

- **Follow people.** The Following tab shows puzzles from people you follow and the contests they host.
- **Private contests.** A private contest gets an invite code. Entering the code registers you, and RLS keeps its puzzles hidden from everyone else.
- **Autosaving editor.** Drafts save as you type, a toolbar inserts fenced code blocks, and every puzzle has a private scratchpad for tracing the code.

## Stack

Vite + React, Supabase (Auth, Postgres + RLS, Storage, Realtime), Vercel.

## Run locally

```bash
npm install
npm run dev
```

The schema is in `supabase/migrations/`. Run the files in order in the Supabase SQL editor, and turn on anonymous sign-ins under Authentication.
