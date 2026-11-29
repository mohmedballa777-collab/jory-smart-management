import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const resources: Record<string, string> = {
  products: "jory_products",
  inventory_movements: "jory_inventory_movements",
  sales: "jory_sales",
  sale_items: "jory_sale_items",
  purchases: "jory_purchases",
  purchase_items: "jory_purchase_items",
  expenses: "jory_expenses",
  production_batches: "jory_production_batches",
  quality_tests: "jory_quality_tests",
  formulations: "jory_formulations",
  lab_experiments: "jory_lab_experiments",
  research_sources: "jory_research_sources",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}
function getPublishableKey(): string {
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      if (keys.default) return keys.default;
    } catch { console.error("JORY_DATA_BRIDGE_INVALID_PUBLISHABLE_KEYS"); }
  }
  return Deno.env.get("SUPABASE_ANON_KEY") || "";
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = getPublishableKey();
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !key) return reply({ error: "backend_not_configured" }, 503);
  if (!authorization.startsWith("Bearer ")) return reply({ error: "authentication_required" }, 401);
  const accessToken = authorization.slice("Bearer ".length).trim();
  if (!accessToken) return reply({ error: "authentication_required" }, 401);
  const supabase = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const { data: userResult, error: userError } = await supabase.auth.getUser(accessToken);
    if (userError || !userResult.user) return reply({ error: "invalid_session" }, 401);
    if (req.method === "GET") {
      const params = new URL(req.url).searchParams;
      const organizationId = params.get("organization_id") || "";
      const resource = params.get("resource") || "";
      if (!organizationId) return reply({ error: "organization_id_required" }, 400);
      const limit = Math.min(Math.max(Number(params.get("limit") || 200), 1), 500);
      if (resource === "all") {
        const output: Record<string, unknown[]> = {};
        for (const [name, table] of Object.entries(resources)) {
          const { data, error } = await supabase.from(table).select("*").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(limit);
          if (error) return reply({ error: "export_failed", resource: name, detail: error.message }, 403);
          output[name] = data || [];
        }
        const { data: snapshot, error: snapshotError } = await supabase.from("jory_business_data")
          .select("data,revision,updated_at").eq("organization_id", organizationId).maybeSingle();
        if (snapshotError) return reply({ error: "snapshot_export_failed", detail: snapshotError.message }, 403);
        output.business_snapshot = snapshot ? [snapshot] : [];
        return reply({ organization_id: organizationId, exported_at: new Date().toISOString(), data: output });
      }
      if (resource === "business_snapshot") {
        const { data, error } = await supabase.from("jory_business_data")
          .select("data,revision,updated_at").eq("organization_id", organizationId).maybeSingle();
        if (error) return reply({ error: "export_failed", detail: error.message }, 403);
        return reply({ organization_id: organizationId, resource, exported_at: new Date().toISOString(), count: data ? 1 : 0, rows: data ? [data] : [] });
      }
      const table = resources[resource];
      if (!table) return reply({ error: "unsupported_resource", allowed: [...Object.keys(resources), "business_snapshot"] }, 400);
      const { data, error } = await supabase.from(table).select("*").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(limit);
      if (error) return reply({ error: "export_failed", detail: error.message }, 403);
      return reply({ organization_id: organizationId, resource, exported_at: new Date().toISOString(), count: data?.length || 0, rows: data || [] });
    }
    const body = await req.json();
    if (!body || body.action !== "stage_import") return reply({ error: "unsupported_action" }, 400);
    if (!body.organization_id || !body.payload || typeof body.payload !== "object" || Array.isArray(body.payload)) return reply({ error: "organization_id_and_object_payload_required" }, 400);
    if (JSON.stringify(body.payload).length > 900000) return reply({ error: "payload_too_large_max_900kb" }, 413);
    const source = ["chatgpt", "csv", "json", "manual", "api"].includes(body.source) ? body.source : "chatgpt";
    const { data, error } = await supabase.from("jory_import_batches").insert({
      organization_id: body.organization_id, source, status: "pending_review",
      payload: body.payload,
      validation_report: body.validation_report && typeof body.validation_report === "object" ? body.validation_report : {},
      created_by: userResult.user.id,
    }).select("id, status, source, created_at").single();
    if (error) return reply({ error: "import_staging_failed", detail: error.message }, 403);
    return reply({ message: "Import staged for owner review; no business records were changed.", import: data }, 201);
  } catch (error) {
    console.error("JORY_DATA_BRIDGE_ERROR", error instanceof Error ? error.name : "unknown");
    return reply({ error: "internal_error" }, 500);
  }
});