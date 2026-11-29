import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ success: false, error: "Invitation service is not configured." }, 503);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ success: false, error: "Authentication required." }, 401);

  let body: { organizationId?: string; email?: string; role?: string };
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid JSON body." }, 400); }
  const organizationId = body.organizationId?.trim();
  const email = body.email?.trim().toLowerCase();
  const role = body.role;
  if (!organizationId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) return json({ success: false, error: "Invalid organization." }, 400);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ success: false, error: "A valid email address is required." }, 400);
  if (!["admin", "supervisor", "employee", "viewer"].includes(role || "")) return json({ success: false, error: "Unsupported membership role." }, 400);

  const userClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json({ success: false, error: "Invalid or expired session." }, 401);

  const adminClient = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: actor, error: actorError } = await adminClient.from("jory_memberships")
    .select("role").eq("organization_id", organizationId).eq("user_id", authData.user.id).maybeSingle();
  if (actorError) return json({ success: false, error: "Could not verify organization permissions." }, 500);
  if (!actor || !["owner", "admin"].includes(actor.role)) return json({ success: false, error: "Only an organization owner or admin may invite members." }, 403);
  if (role === "admin" && actor.role !== "owner") return json({ success: false, error: "Only the organization owner may invite an admin." }, 403);

  const { data: invite, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email);
  if (inviteError || !invite.user) return json({ success: false, error: inviteError?.message || "Invitation could not be created." }, 400);
  const { error: insertError } = await adminClient.from("jory_memberships").insert({
    organization_id: organizationId, user_id: invite.user.id, role, permissions: [],
  });
  if (insertError) {
    await adminClient.auth.admin.deleteUser(invite.user.id);
    return json({ success: false, error: "Invitation was rolled back because membership creation failed." }, 500);
  }
  return json({ success: true, email, role });
});
