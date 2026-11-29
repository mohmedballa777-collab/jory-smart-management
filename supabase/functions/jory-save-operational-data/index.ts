import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const stable = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (isObject(value)) return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + stable(value[k])).join(",") + "}";
  return JSON.stringify(value) ?? "undefined";
};
const same = (a: unknown, b: unknown) => stable(a) === stable(b);
const DEFAULTS: Record<string, unknown> = {
  sales: [], expenses: [], stock: [], purchases: [], productions: [], recipes: [],
  qualityChecks: [], movements: [], customers: [], receipts: [], staff: [],
  attendance: [], payrollPayments: [], tasks: [], labExperiments: [],
  users: [{ id: "owner", name: "محمد مصطفى بله", role: "مدير عام" }],
  project: "TRUST - الصابون", cashMovements: [],
};
const array = (data: Record<string, unknown>, key: string): unknown[] =>
  Array.isArray(data[key]) ? data[key] as unknown[] : [];
const keysOutside = (incoming: Record<string, unknown>, current: Record<string, unknown>, allowed: Set<string>) => {
  const keys = new Set([...Object.keys(incoming), ...Object.keys(current)]);
  return [...keys].filter(k => !allowed.has(k) && !same(incoming[k], current[k]));
};

function validateEmployeeSale(current: Record<string, unknown>, incoming: Record<string, unknown>) {
  const oldSales = array(current, "sales");
  const newSales = array(incoming, "sales");
  if (newSales.length !== oldSales.length + 1 || !same(newSales.slice(1), oldSales)) {
    return "الموظف يستطيع إضافة عملية بيع جديدة فقط، ولا يستطيع تعديل أو حذف المبيعات السابقة.";
  }
  const sale = newSales[0] as Record<string, unknown>;
  if (!isObject(sale) || typeof sale.id !== "string" || !sale.id || typeof sale.name !== "string" || !sale.name.trim()) return "بيانات البيع غير مكتملة.";
  const amount = Number(sale.amount);
  const paid = Number(sale.paidAmount ?? sale.amount);
  const due = Number(sale.dueAmount ?? (amount - paid));
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(paid) || paid < 0 || paid > amount || !Number.isFinite(due) || Math.abs(due - (amount - paid)) > 0.000001) return "قيمة البيع أو التحصيل غير صحيحة.";

  if (oldSales.some((item: unknown) => isObject(item) && item.id === sale.id)) return "رقم عملية البيع مستخدم مسبقاً.";
  const quantityText = String(sale.quantity ?? "").trim();
  const quantity = quantityText ? Number(quantityText) : 0;
  if (!quantityText || !Number.isFinite(quantity) || quantity <= 0 || typeof sale.itemId !== "string" || !sale.itemId) return "يجب إدخال صنف مخزني وكمية صحيحة لكل عملية بيع للموظف.";

  const oldStock = array(current, "stock");
  const newStock = array(incoming, "stock");
  const soldItem = oldStock.find((item: unknown) => isObject(item) && item.id === sale.itemId) as Record<string, unknown> | undefined;
  if (!soldItem || String(soldItem.name ?? "").trim().toLowerCase() !== String(sale.name ?? "").trim().toLowerCase()) return "الصنف المباع غير موجود في المخزون أو اسمه لا يطابق سجل الصنف.";
  if (!Number.isFinite(Number(soldItem.quantity)) || Number(soldItem.quantity) < quantity) return "رصيد المخزون غير كافٍ لهذه العملية.";

  if (newStock.length !== oldStock.length) return "الموظف لا يستطيع إضافة أصناف أو حذفها من المخزون.";
  let changedStock: { id: string; before: number; after: number } | null = null;
  for (let i = 0; i < oldStock.length; i++) {
    const before = oldStock[i] as Record<string, unknown>;
    const after = newStock[i] as Record<string, unknown>;
    if (!isObject(before) || !isObject(after) || before.id !== after.id) return "ترتيب أو هوية المخزون غير صالحة.";
    const beforeRest = { ...before }; delete beforeRest.quantity;
    const afterRest = { ...after }; delete afterRest.quantity;
    if (!same(beforeRest, afterRest)) return "الموظف لا يستطيع تعديل بيانات الأصناف.";
    if (!same(before.quantity, after.quantity)) {
      if (changedStock) return "عملية البيع يجب أن تخصم من صنف مخزني واحد فقط.";
      changedStock = { id: String(before.id), before: Number(before.quantity), after: Number(after.quantity) };
    }
  }

  const oldMovements = array(current, "movements");
  const newMovements = array(incoming, "movements");
  const oldProductions = array(current, "productions");
  const newProductions = array(incoming, "productions");
  const existingLots = oldProductions.filter((item: unknown) => isObject(item) &&
    (item.productId === sale.itemId || String(item.productName ?? "").trim().toLowerCase() === String(soldItem.name ?? "").trim().toLowerCase()));
  if (existingLots.length && !sale.lotNumber) return "هذا الصنف مرتبط بتشغيلات إنتاج؛ يجب تحديد رقم التشغيلة.";
  if (sale.lotNumber) {
    const selected = existingLots.find((item: unknown) => isObject(item) && String(item.lotNumber ?? "").trim().toLowerCase() === String(sale.lotNumber).trim().toLowerCase()) as Record<string, unknown> | undefined;
    if (!selected || selected.qualityStatus !== "مقبول" || Number(selected.remainingQuantity ?? selected.outputQuantity) < quantity) return "التشغيلة غير متاحة أو غير معتمدة أو رصيدها غير كافٍ.";
  }
  if (quantity > 0) {
    if (sale.itemId === undefined || !changedStock || changedStock.id !== sale.itemId ||
      !Number.isFinite(changedStock.before) || Math.abs(changedStock.before - changedStock.after - quantity) > 0.000001) {
      return "خصم المخزون لا يطابق كمية البيع.";
    }
    if (newMovements.length !== oldMovements.length + 1 || !same(newMovements.slice(0, -1), oldMovements)) return "حركة المخزون المرتبطة بالبيع غير صحيحة.";
    const movement = newMovements[newMovements.length - 1] as Record<string, unknown>;
    if (!isObject(movement) || movement.id !== sale.id || movement.itemId !== sale.itemId || movement.type !== "بيع" || Number(movement.quantity) !== quantity) return "بيانات حركة المخزون لا تطابق البيع.";
  } else {
    if (changedStock || !same(newMovements, oldMovements)) return "لا يجوز تغيير المخزون دون كمية بيع مرتبطة.";
  }

  if (sale.lotNumber) {
    if (newProductions.length !== oldProductions.length) return "سجل التشغيلات غير صالح.";
    let changedLot = false;
    for (let i = 0; i < oldProductions.length; i++) {
      const before = oldProductions[i] as Record<string, unknown>;
      const after = newProductions[i] as Record<string, unknown>;
      if (!isObject(before) || !isObject(after) || before.id !== after.id) return "هوية التشغيلة غير صالحة.";
      const beforeRest = { ...before }; delete beforeRest.remainingQuantity;
      const afterRest = { ...after }; delete afterRest.remainingQuantity;
      if (!same(beforeRest, afterRest)) return "الموظف لا يستطيع تعديل بيانات التشغيلة.";
      if (!same(before.remainingQuantity, after.remainingQuantity)) {
        if (changedLot || before.lotNumber !== sale.lotNumber ||
          Math.abs(Number(before.remainingQuantity ?? before.outputQuantity) - Number(after.remainingQuantity) - quantity) > 0.000001) return "خصم رصيد التشغيلة غير صحيح.";
        changedLot = true;
      }
    }
    if (!changedLot) return "لم يتم تحديث رصيد التشغيلة المرتبطة بالبيع.";
  } else if (!same(newProductions, oldProductions)) {
    return "لا يجوز تعديل التشغيلات في عملية بيع دون رقم تشغيلة.";
  }

  const oldCash = array(current, "cashMovements");
  const newCash = array(incoming, "cashMovements");
  if (paid > 0) {
    if (newCash.length !== oldCash.length + 1 || !same(newCash.slice(1), oldCash)) return "سجل التحصيل المرتبط بالبيع غير صحيح.";
    const cash = newCash[0] as Record<string, unknown>;
    if (!isObject(cash) || cash.referenceId !== sale.id || cash.direction !== "in" || Number(cash.amount) !== paid) return "قيمة التحصيل لا تطابق البيع.";
  } else if (!same(newCash, oldCash)) {
    return "لا يجوز إضافة حركة نقدية دون تحصيل مرتبط بالبيع.";
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ success: false, error: "Operational service is not configured." }, 503);
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ success: false, error: "Authentication required." }, 401);

  let body: { organizationId?: string; baseRevision?: number; data?: unknown };
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid JSON body." }, 400); }
  const { organizationId, baseRevision, data } = body;
  if (!organizationId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) return json({ success: false, error: "Invalid organization." }, 400);
  if (!Number.isSafeInteger(baseRevision) || Number(baseRevision) < 1) return json({ success: false, error: "Invalid base revision." }, 400);
  if (!isObject(data) || JSON.stringify(data).length > 1500000) return json({ success: false, error: "Invalid or oversized operational data." }, 413);

  const userClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json({ success: false, error: "Invalid or expired session." }, 401);
  const adminClient = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: membership, error: membershipError } = await adminClient.from("jory_memberships")
    .select("role").eq("organization_id", organizationId).eq("user_id", authData.user.id).maybeSingle();
  if (membershipError) return json({ success: false, error: "Could not verify organization membership." }, 500);
  if (!membership || !["supervisor", "employee"].includes(membership.role)) return json({ success: false, error: "This role cannot write operational data." }, 403);

  const { data: row, error: readError } = await adminClient.from("jory_business_data")
    .select("data,revision").eq("organization_id", organizationId).maybeSingle();
  if (readError) return json({ success: false, error: "Could not load the current organization data." }, 500);
  if (!row || Number(row.revision) !== Number(baseRevision)) return json({ success: false, error: "The organization data changed or has not been initialized. Refresh the organization data and try again.", code: "REVISION_CONFLICT" }, 409);
  const current = { ...DEFAULTS, ...(isObject(row.data) ? row.data : {}) };
  const incoming = data as Record<string, unknown>;
  const allowed = membership.role === "supervisor"
    ? new Set(["sales", "stock", "movements", "productions", "recipes", "cashMovements"])
    : new Set(["sales", "stock", "movements", "productions", "cashMovements"]);
  const forbidden = keysOutside(incoming, current, allowed);
  if (forbidden.length) return json({ success: false, error: "Your role cannot change these data areas: " + forbidden.join(", ") }, 403);

  for (const key of allowed) {
    if (key in incoming && !Array.isArray(incoming[key])) return json({ success: false, error: "Invalid operational list: " + key }, 400);
  }
  if (membership.role === "employee") {
    const validationError = validateEmployeeSale(current, incoming);
    if (validationError) return json({ success: false, error: validationError }, 403);
  }

  const merged = { ...(isObject(row.data) ? row.data : {}) };
  for (const key of allowed) if (key in incoming) merged[key] = incoming[key];
  const { data: saved, error: writeError } = await adminClient.from("jory_business_data")
    .update({ data: merged, revision: Number(row.revision) + 1, updated_by: authData.user.id, updated_at: new Date().toISOString() })
    .eq("organization_id", organizationId).eq("revision", Number(baseRevision))
    .select("revision,updated_at").maybeSingle();
  if (writeError) return json({ success: false, error: "Could not save operational data." }, 500);
  if (!saved) return json({ success: false, error: "Another user saved first. Refresh before retrying.", code: "REVISION_CONFLICT" }, 409);
  return json({ success: true, revision: Number(saved.revision), updatedAt: saved.updated_at });
});
