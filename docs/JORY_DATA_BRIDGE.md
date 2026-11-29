# Jory Operational Data and Virtual Lab

## Current backend

Supabase project: `auxoehfzccqdouimaiyh` (existing free organization; no new project created).

Before schema expansion, a snapshot was saved in `public.jory_system_backups` with the organization, memberships, and business-data JSON. No production records were deleted.

The operational schema includes:
- Products and inventory movements
- Sales and sale items
- Purchases and purchase items
- Expenses
- Production batches
- Quality tests
- Formulations
- Virtual lab experiments
- Research source registry
- Import staging batches

RLS is enabled on every new operational table. Organization members can read; owner/admin roles can write. The import bridge only stages incoming data for review.

## Edge Function

`/functions/v1/jory-data-bridge` is deployed with JWT verification enabled.

- `GET ?organization_id=<uuid>&resource=products&limit=200`
- `GET ?organization_id=<uuid>&resource=all&limit=200`
- `POST` with `{"action":"stage_import","organization_id":"<uuid>","source":"chatgpt","payload":{...}}`

The request must include a valid Supabase user access token in `Authorization: Bearer ...` and a publishable project key in `apikey`. The function explicitly validates the access token and passes it to `auth.getUser(token)`; RLS is enforced by the caller's authenticated session. `resource=all` also includes the legacy `business_snapshot` from `jory_business_data`. Do not put a secret/service-role key in a client or ChatGPT prompt.

## ChatGPT exchange

The mobile app exports the current business-data snapshot as JSON via the Android share sheet. ChatGPT can analyze it and return JSON. The new safe merge action appends new records by ID and does not replace existing records. Full restore remains a separate explicit action.

## Open research sources

- FAOSTAT: https://www.fao.org/faostat/
- FAO AGRIS: https://www.fao.org/agris/agris-ods
- USDA FoodData Central: https://fdc.nal.usda.gov/api-guide/
- WHO Nutrition and Food Safety databases: https://www.who.int/teams/nutrition-and-food-safety/databases

USDA FoodData Central requires a data.gov API key. Store it only as a backend secret. Confirm licensing and source dates before using data in product specifications.

## Limitations

The existing app still syncs its legacy business records as a single JSON snapshot in `jory_business_data`. The relational tables are ready but the app's full CRUD migration into those tables is not complete. The current virtual lab screen stores experiments in the app snapshot. A Custom GPT OAuth/action connection has not been configured.
