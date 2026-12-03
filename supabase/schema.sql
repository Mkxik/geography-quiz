-- Shared leaderboard for the geography quiz. Run once in the Supabase SQL editor.
-- The app talks to this table with the project's public (publishable / anon) key, so row level
-- security allows only reading and adding scores: nobody can change or delete them from the app.

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  game        text not null check (game in ('classic', 'random', 'map', 'continents', 'doppelgangers', 'challenge')),
  board       text not null check (char_length(board) between 1 and 160),
  board_label text not null check (char_length(board_label) between 1 and 200),
  player      text not null check (char_length(btrim(player)) between 1 and 24),
  points      integer not null check (points between -100000 and 2000000),
  correct     integer not null check (correct >= 0),
  total       integer not null check (total between 1 and 400),
  time_ms     integer not null check (time_ms between 0 and 86400000),
  check (correct <= total)
);

create index if not exists scores_board_rank on public.scores (board, points desc, time_ms);
create index if not exists scores_game_rank on public.scores (game, points desc, time_ms);

alter table public.scores enable row level security;

drop policy if exists "Scores are public" on public.scores;
create policy "Scores are public" on public.scores for select to anon, authenticated using (true);

drop policy if exists "Anyone can add a score" on public.scores;
create policy "Anyone can add a score" on public.scores for insert to anon, authenticated with check (true);

revoke all on public.scores from anon, authenticated;
grant select, insert on public.scores to anon, authenticated;
