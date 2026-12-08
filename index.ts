import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: "service_unavailable" }, 503);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: callerData, error: callerError } = await authClient.auth.getUser(token);
    if (callerError || !callerData.user || callerData.user.app_metadata?.role !== "admin") {
      return json({ error: "forbidden" }, 403);
    }

    const body = await req.json();
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const plan = body?.plan === "premium" ? "premium" : body?.plan === "vip" ? "vip" : null;
    if (!email || !email.includes("@") || !plan) return json({ error: "invalid_request" }, 400);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let matchedUser: { id: string; email?: string } | null = null;
    for (let page = 1; page <= 20 && !matchedUser; page += 1) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return json({ error: "service_unavailable" }, 503);
      matchedUser = data.users.find((candidate) => candidate.email?.toLowerCase() === email) ?? null;
      if (data.users.length < 1000) break;
    }

    if (!matchedUser) return json({ error: "account_not_found" }, 404);

    const startsAt = new Date();
    const expiresAt = new Date(startsAt);
    expiresAt.setDate(expiresAt.getDate() + (plan === "vip" ? 10 : 90));

    const { error: upsertError } = await adminClient
      .from("animation_entitlements")
      .upsert(
        {
          user_id: matchedUser.id,
          plan,
          starts_at: startsAt.toISOString(),
          expires_at: expiresAt.toISOString(),
        },
        { onConflict: "user_id" },
      );

    if (upsertError) return json({ error: "grant_failed" }, 500);

    return json({ plan, expiresAt: expiresAt.toISOString() });
  } catch {
    return json({ error: "internal_error" }, 500);
  }
});
