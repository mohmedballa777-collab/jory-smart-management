# Almustaqbal D1 bridge — deployment notes

The deployed Worker is `jory-data-api` and uses the existing Supabase Auth project only to validate user access tokens. The D1 database is `almustaqbal`.

## Endpoints

- `GET /health` — service health (no authentication).
- `GET /?resource=jory_memberships` — memberships for the authenticated user.
- `GET /?resource=jory_business_data&organization_id=<uuid>` — organization snapshot and revision.
- `POST /` — JSON body for snapshot write:
  `{"resource":"jory_business_data","organization_id":"<uuid>","expected_revision":1,"data":{...}}`

Every data request requires `Authorization: Bearer <Supabase access token>`. The API verifies the token against the existing Supabase Auth endpoint, then checks the user's organization membership in D1. Only `owner` and `admin` roles can write. Snapshot writes use an expected-revision check and return HTTP 409 on conflict.

## Important migration status

The Expo client now routes business snapshot reads and writes through `jory-data-api`:
- Owner/admin snapshot inspection, upload, download, and automatic sync use the D1 bridge.
- Staff snapshot loading uses the D1 bridge.
- Supabase remains in place for sign-in, session refresh, organization creation, and membership discovery. This is intentional during the transition.
- The client retains local AsyncStorage backups and checks the D1 revision before writing.

The mobile-client integration is committed on the migration branch. Public API smoke tests now pass: `GET /health` returns HTTP 200 with the expected service/database identity, and an unauthenticated organization-data request is rejected with HTTP 401. Authenticated device-level read/write and revision-conflict tests have **not yet been run**. Keep this PR in draft and keep Supabase enabled until a real signed-in device confirms the bridge works. Do not declare production cutover complete yet.

## CORS

The current Worker allows cross-origin requests for compatibility with mobile/web clients. It does not use cookies; bearer-token authentication is required. For a web deployment, narrow `Access-Control-Allow-Origin` to the exact production origin.

## Security notes

- No Supabase service-role key is exposed to the client or Worker.
- Membership is checked server-side for every organization-scoped request.
- Writes are restricted to owner/admin and server-owned identity/status fields are overwritten.
- System tables and membership/organization tables are not writable through the generic insert endpoint.
- Keep the existing Supabase snapshot and local AsyncStorage backups until the migration has been verified.
