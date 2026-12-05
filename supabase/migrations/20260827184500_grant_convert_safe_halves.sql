-- ── Grant execute on convert_safe_halves to authenticated ─────────────────────
-- Fixes: permission denied for function convert_safe_halves when called by authenticated users via Server Action

GRANT EXECUTE ON FUNCTION public.convert_safe_halves(uuid, integer, text, text, uuid) TO authenticated, service_role;
