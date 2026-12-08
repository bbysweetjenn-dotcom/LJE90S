/*
# Create secure animation manager entitlements and quota

1. New Tables
- `animation_entitlements`
  - `id` (uuid, primary key)
  - `user_id` (uuid, unique owner reference to auth.users)
  - `plan` (text, either `vip` or `premium`)
  - `starts_at` (timestamptz)
  - `expires_at` (timestamptz)
  - `created_at` (timestamptz)
- `animation_quota`
  - `user_id` (uuid, primary key and owner reference to auth.users)
  - `cycle_started_at` (timestamptz)
  - `uses` (integer, number of claimed exports in the current cycle)
  - `updated_at` (timestamptz)

2. Security
- Enable RLS on both tables.
- Authenticated users can only read their own entitlement and quota rows.
- No client role receives direct insert, update, or delete privileges on either table.
- A security-definer function performs the entitlement check and atomically claims one export.
- Anonymous users cannot execute the quota function.

3. Quota Rules
- An active VIP or Premium entitlement is required.
- Each user may claim at most 25 exports in a 12-hour cycle.
- The cycle resets automatically after 12 hours.
- The function validates that a generated pack contains at least 25 animation IDs.

4. Important Notes
- This migration only supports the legitimate workflow for the user's own Roblox animation assets.
- It does not authorize changing another player's animations or bypassing Roblox permissions.
- VIP/Premium entitlements are provisioned by a trusted admin/payment workflow; the browser cannot grant itself access.
*/

CREATE TABLE IF NOT EXISTS animation_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('vip', 'premium')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS animation_quota (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cycle_started_at timestamptz NOT NULL DEFAULT now(),
  uses integer NOT NULL DEFAULT 0 CHECK (uses >= 0 AND uses <= 25),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE animation_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE animation_quota ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON animation_entitlements TO authenticated;
GRANT SELECT ON animation_quota TO authenticated;

DROP POLICY IF EXISTS "users_select_own_animation_entitlement" ON animation_entitlements;
CREATE POLICY "users_select_own_animation_entitlement"
ON animation_entitlements FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_insert_own_animation_entitlement" ON animation_entitlements;
CREATE POLICY "users_insert_own_animation_entitlement"
ON animation_entitlements FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "users_update_own_animation_entitlement" ON animation_entitlements;
CREATE POLICY "users_update_own_animation_entitlement"
ON animation_entitlements FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "users_delete_own_animation_entitlement" ON animation_entitlements;
CREATE POLICY "users_delete_own_animation_entitlement"
ON animation_entitlements FOR DELETE
TO authenticated
USING (false);

DROP POLICY IF EXISTS "users_select_own_animation_quota" ON animation_quota;
CREATE POLICY "users_select_own_animation_quota"
ON animation_quota FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_insert_own_animation_quota" ON animation_quota;
CREATE POLICY "users_insert_own_animation_quota"
ON animation_quota FOR INSERT
TO authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "users_update_own_animation_quota" ON animation_quota;
CREATE POLICY "users_update_own_animation_quota"
ON animation_quota FOR UPDATE
TO authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "users_delete_own_animation_quota" ON animation_quota;
CREATE POLICY "users_delete_own_animation_quota"
ON animation_quota FOR DELETE
TO authenticated
USING (false);

CREATE OR REPLACE FUNCTION claim_animation_manager_export(p_animation_count integer)
RETURNS TABLE (remaining integer, reset_at timestamptz, plan text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_plan text;
  v_cycle_started_at timestamptz;
  v_uses integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'authentication_required';
  END IF;

  IF p_animation_count IS NULL OR p_animation_count < 25 OR p_animation_count > 500 THEN
    RAISE EXCEPTION 'minimum_25_animation_ids_required';
  END IF;

  SELECT e.plan
  INTO v_plan
  FROM animation_entitlements e
  WHERE e.user_id = v_user_id
    AND e.starts_at <= now()
    AND e.expires_at > now()
  LIMIT 1;

  IF v_plan IS NULL THEN
    RAISE EXCEPTION 'vip_entitlement_required';
  END IF;

  INSERT INTO animation_quota (user_id)
  VALUES (v_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT q.cycle_started_at, q.uses
  INTO v_cycle_started_at, v_uses
  FROM animation_quota q
  WHERE q.user_id = v_user_id
  FOR UPDATE;

  IF v_cycle_started_at <= now() - interval '12 hours' THEN
    v_cycle_started_at := now();
    v_uses := 0;
  END IF;

  IF v_uses >= 25 THEN
    UPDATE animation_quota
    SET cycle_started_at = v_cycle_started_at,
        uses = v_uses,
        updated_at = now()
    WHERE user_id = v_user_id;
    RAISE EXCEPTION 'animation_export_quota_exhausted';
  END IF;

  v_uses := v_uses + 1;

  UPDATE animation_quota
  SET cycle_started_at = v_cycle_started_at,
      uses = v_uses,
      updated_at = now()
  WHERE user_id = v_user_id;

  RETURN QUERY SELECT 25 - v_uses, v_cycle_started_at + interval '12 hours', v_plan;
END;
$$;

REVOKE EXECUTE ON FUNCTION claim_animation_manager_export(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_animation_manager_export(integer) TO authenticated;
