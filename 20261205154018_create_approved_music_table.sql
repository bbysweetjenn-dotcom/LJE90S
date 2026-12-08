/*
# Create approved_music table for Music Approved uploads

1. New Tables
- `approved_music`
  - `id` (uuid, primary key)
  - `user_id` (uuid, not null, defaults to the signed-in user, references auth.users)
  - `title` (text, not null) - display name of the track
  - `file_path` (text, not null) - storage path inside the `approved-music` bucket
  - `file_size` (bigint, not null) - size in bytes
  - `duration_seconds` (numeric) - duration of the audio
  - `speed` (numeric, default 1.0) - playback speed chosen
  - `amplification` (numeric, default 1.0) - amplification chosen
  - `status` (text, default 'approved') - track status
  - `created_at` (timestamptz)

2. Security
- Enable RLS on `approved_music`.
- Grant SELECT, INSERT, DELETE to `authenticated` only.
- Owner-scoped policies: each user can read, insert, and delete only their own tracks.
- SELECT policy has USING only; INSERT has WITH CHECK; DELETE has USING.

3. Notes
- The frontend inserts without `user_id`; the database default `auth.uid()` fills it in.
- MP3 files themselves live in Supabase Storage bucket `approved-music` (private),
  served via signed URLs; the bucket is created in the dashboard or via a follow-up step.
*/

CREATE TABLE IF NOT EXISTS approved_music (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_path text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0,
  duration_seconds numeric,
  speed numeric NOT NULL DEFAULT 1.0,
  amplification numeric NOT NULL DEFAULT 1.0,
  status text NOT NULL DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE approved_music ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON approved_music TO authenticated;

DROP POLICY IF EXISTS "users_select_own_tracks" ON approved_music;
CREATE POLICY "users_select_own_tracks"
ON approved_music FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_insert_own_tracks" ON approved_music;
CREATE POLICY "users_insert_own_tracks"
ON approved_music FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_delete_own_tracks" ON approved_music;
CREATE POLICY "users_delete_own_tracks"
ON approved_music FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS approved_music_user_created_idx
ON approved_music (user_id, created_at DESC);
