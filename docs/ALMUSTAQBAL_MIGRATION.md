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

This bridge is deployed, but the Expo application has **not yet been switched** to it. The app continues to use Supabase for its current snapshot synchronization and login/membership operations. Do not remove Supabase or treat D1 as the production source until the mobile client is updated and authenticated read/write tests pass.

## CORS

The current Worker allows cross-origin requests for compatibility with mobile/web clients. It does not use cookies; bearer-token authentication is required. For a web deployment, narrow `Access-Control-Allow-Origin` to the exact production origin.

## Security notes

- No Supabase service-role key is exposed to the client or Worker.
- Membership is checked server-side for every organization-scoped request.
- Writes are restricted to owner/admin and server-owned identity/status fields are overwritten.
- System tables and membership/organization tables are not writable through the generic insert endpoint.
- Keep the existing Supabase snapshot and local AsyncStorage backups until the migration has been verified.
