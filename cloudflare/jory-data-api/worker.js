const TABLES = new Set(["jory_business_data","jory_chat_audit","jory_expenses","jory_formulations","jory_import_batches","jory_inventory_movements","jory_lab_experiments","jory_library_books","jory_memberships","jory_organizations","jory_production_batches","jory_products","jory_purchase_items","jory_purchases","jory_quality_tests","jory_research_sources","jory_sale_items","jory_sales","jory_system_backups"]);
const WRITE_BLOCKED = new Set(["jory_memberships","jory_organizations","jory_chat_audit","jory_system_backups"]);
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"86400","Vary":"Origin"};
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const isObject = v => v && typeof v==="object" && !Array.isArray(v);
export default { async fetch(request,env) {
  if(request.method==="OPTIONS") return new Response(null,{headers:cors});
  const url=new URL(request.url);
  if(url.pathname==="/health" && request.method==="GET") return json({ok:true,service:"jory-data-api",database:"almustaqbal",version:3});
  if(!["GET","POST"].includes(request.method)) return json({error:"METHOD_NOT_ALLOWED"},405);
  const auth=request.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer ")) return json({error:"AUTHENTICATION_REQUIRED"},401);
  const userResp=await fetch(env.SUPABASE_URL+"/auth/v1/user",{headers:{"apikey":env.SUPABASE_PUBLISHABLE_KEY,"Authorization":auth}});
  if(!userResp.ok) return json({error:"INVALID_SESSION"},401);
  const user=await userResp.json();
  if(!user?.id) return json({error:"INVALID_SESSION"},401);
  let body={};
  if(request.method==="POST"){try{body=await request.json()}catch{return json({error:"INVALID_JSON"},400)}}
  const resource=request.method==="GET"?url.searchParams.get("resource"):body.resource;
  if(!TABLES.has(resource)) return json({error:"RESOURCE_NOT_ALLOWED"},400);
  const org=request.method==="GET"?url.searchParams.get("organization_id"):body.organization_id;
  if(resource==="jory_memberships" && !org && request.method==="GET") {
    const rows=await env.DB.prepare("SELECT organization_id,user_id,role,permissions,created_at FROM jory_memberships WHERE user_id=? ORDER BY created_at ASC LIMIT 20").bind(user.id).all();
    return json({data:rows.results||[]});
  }
  if(!org) return json({error:"ORGANIZATION_REQUIRED"},400);
  const membership=await env.DB.prepare("SELECT organization_id,user_id,role,permissions FROM jory_memberships WHERE organization_id=? AND user_id=?").bind(org,user.id).first();
  if(!membership) return json({error:"FORBIDDEN"},403);
  const role=String(membership.role||"").toLowerCase();
  const canWrite=["owner","admin"].includes(role);
  if(request.method==="GET") {
    if(resource==="jory_business_data") {
      const row=await env.DB.prepare("SELECT organization_id,data,revision,updated_by,updated_at FROM jory_business_data WHERE organization_id=?").bind(org).first();
      return json({data:row||null});
    }
    const limit=Math.max(1,Math.min(500,Number(url.searchParams.get("limit")||200)));
    const columns=await env.DB.prepare("PRAGMA table_info("+resource+")").all();
    const names=new Set((columns.results||[]).map(c=>c.name));
    const order=["created_at","updated_at","changed_at","occurred_at","test_date","sale_date","purchase_date"].find(c=>names.has(c));
    const sql="SELECT * FROM "+resource+" WHERE organization_id=?"+(order?" ORDER BY "+order+" DESC":"")+" LIMIT ?";
    const rows=await env.DB.prepare(sql).bind(org,limit).all();
    return json({data:rows.results||[]});
  }
  if(!canWrite) return json({error:"ADMIN_ROLE_REQUIRED"},403);
  if(resource==="jory_business_data") {
    if(!isObject(body.data)) return json({error:"SNAPSHOT_OBJECT_REQUIRED"},400);
    if(JSON.stringify(body.data).length>900000) return json({error:"PAYLOAD_TOO_LARGE"},413);
    const current=await env.DB.prepare("SELECT revision FROM jory_business_data WHERE organization_id=?").bind(org).first();
    const currentRevision=current?Number(current.revision):0;
    if(Number(body.expected_revision)!==currentRevision) return json({error:"REVISION_CONFLICT",current_revision:currentRevision},409);
    const next=currentRevision+1;
    const updatedAt=new Date().toISOString();
    if(current) {
      const saved=await env.DB.prepare("UPDATE jory_business_data SET data=?,revision=?,updated_by=?,updated_at=? WHERE organization_id=? AND revision=?").bind(JSON.stringify(body.data),next,user.id,updatedAt,org,currentRevision).run();
      if((saved.meta?.changes||0)!==1) return json({error:"REVISION_CONFLICT"},409);
    } else {
      await env.DB.prepare("INSERT INTO jory_business_data (organization_id,data,revision,updated_by,updated_at) VALUES (?,?,?,?,?)").bind(org,JSON.stringify(body.data),next,user.id,updatedAt,org).run();
    }
    return json({success:true,revision:next,updated_at:updatedAt});
  }
  if(WRITE_BLOCKED.has(resource)) return json({error:"WRITE_NOT_ALLOWED"},403);
  const columns=await env.DB.prepare("PRAGMA table_info("+resource+")").all();
  const allowed=new Set((columns.results||[]).map(c=>c.name));
  if(!isObject(body.row)) return json({error:"INVALID_ROW"},400);
  const clean={};
  for(const [k,v] of Object.entries(body.row)) if(allowed.has(k) && !["organization_id","created_by","tested_by","reviewed_by","reviewed_at","imported_at","status"].includes(k)) clean[k]=v;
  clean.organization_id=org;
  if(allowed.has("created_by")) clean.created_by=user.id;
  if(allowed.has("tested_by")) clean.tested_by=user.id;
  if(resource==="jory_import_batches") clean.status="pending_review";
  if(allowed.has("id")&&!clean.id) clean.id=crypto.randomUUID();
  if(allowed.has("created_at")&&!clean.created_at) clean.created_at=new Date().toISOString();
  const keys=Object.keys(clean);
  if(!keys.length) return json({error:"EMPTY_ROW"},400);
  const sql="INSERT INTO "+resource+" ("+keys.join(",")+") VALUES ("+keys.map(()=>"?").join(",")+")";
  const values=keys.map(k=>clean[k]===undefined?null:(isObject(clean[k])||Array.isArray(clean[k])?JSON.stringify(clean[k]):clean[k]));
  const saved=await env.DB.prepare(sql).bind(...values).run();
  return json({success:true,changes:saved.meta?.changes??1,row:clean},201);
}};
