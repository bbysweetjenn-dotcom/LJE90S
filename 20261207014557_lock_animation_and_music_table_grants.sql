/*
# Lock private tool data grants

1. Modified Tables
- `approved_music`: revoke all direct Data API privileges from anonymous users and keep only SELECT, INSERT, and DELETE for authenticated users.
- `animation_entitlements`: revoke all direct privileges from anonymous users and keep SELECT for authenticated users.
- `animation_quota`: revoke all direct privileges from anonymous users and keep SELECT for authenticated users.

2. Security
- Grants now match the owner-scoped RLS policies.
- Anonymous clients cannot read, insert, update, or delete private music, entitlement, or quota rows.
- Authenticated clients cannot directly write entitlement or quota state; the server-side quota function remains the only mutation path for quota claims.

3. Important Notes
- Existing user data is preserved.
- This migration changes permissions only; it does not delete rows or columns.
*/

REVOKE ALL ON approved_music FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON approved_music TO authenticated;
REVOKE UPDATE ON approved_music FROM authenticated;

REVOKE ALL ON animation_entitlements FROM anon, authenticated;
GRANT SELECT ON animation_entitlements TO authenticated;

REVOKE ALL ON animation_quota FROM anon, authenticated;
GRANT SELECT ON animation_quota TO authenticated;
