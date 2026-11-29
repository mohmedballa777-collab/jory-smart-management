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
  if (!url || !anon || !service) return json({ success: false, error: "Member service is not configured." }, 503);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ success: false, error: "Authentication required." }, 401);

  let body: { organizationId?: string; userId?: string; action?: string; role?: string };
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid JSON body." }, 400); }
  const { organizationId, userId, action, role } = body;
  if (!organizationId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) return json({ success: false, error: "Invalid organization." }, 400);
  if (!userId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) return json({ success: false, error: "Invalid member." }, 400);
  if (!["remove", "set_role"].includes(action || "")) return json({ success: false, error: "Unsupported member action." }, 400);
  if (action === "set_role" && !["admin", "supervisor", "employee", "viewer"].includes(role || "")) return json({ success: false, error: "Unsupported role." }, 400);

  const userClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json({ success: false, error: "Invalid or expired session." }, 401);
  if (authData.user.id === userId) return json({ success: false, error: "You cannot remove or change your own organization membership here." }, 403);

  const adminClient = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: actor, error: actorError } = await adminClient.from("jory_memberships").select("role")
    .eq("organization_id", organizationId).eq("user_id", authData.user.id).maybeSingle();
  if (actorError) return json({ success: false, error: "Could not verify organization permissions." }, 500);
  if (!actor || !["owner", "admin"].includes(actor.role)) return json({ success: false, error: "Only owner/admin may manage members." }, 403);
  if (action === "set_role" && role === "admin" && actor.role !== "owner") return json({ success: false, error: "Only the owner may assign admin role." }, 403);

  const { data: target, error: targetError } = await adminClient.from("jory_memberships").select("role")
    .eq("organization_id", organizationId).eq("user_id", userId).maybeSingle();
  if (targetError) return json({ success: false, error: "Could not verify target membership." }, 500);
  if (!target) return json({ success: false, error: "Membership not found." }, 404);
  if (target.role === "owner") return json({ success: false, error: "Owner membership is protected." }, 403);
  if (target.role === "admin" && actor.role !== "owner") return json({ success: false, error: "Only the owner may manage an admin membership." }, 403);

  if (action === "remove") {
    const { data:deleted, error } = await adminClient.from("jory_memberships").delete()
      .eq("organization_id", organizationId).eq("user_id", userId).neq("role", "owner").select("user_id");
    if (error) return json({ success: false, error: "Could not remove membership." }, 500);
    if (!deleted?.length) return json({ success: false, error: "Membership was not removed." }, 409);
    return json({ success: true, action: "remove" });
  }

  const { data:updated, error } = await adminClient.from("jory_memberships").update({ role })
    .eq("organization_id", organizationId).eq("user_id", userId).neq("role", "owner").select("user_id,role");
  if (error) return json({ success: false, error: "Could not update membership role." }, 500);
  if (!updated?.length) return json({ success: false, error: "Membership role was not updated." }, 409);
  return json({ success: true, action: "set_role", role });
});
