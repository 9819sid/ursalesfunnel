# API Contracts — LeadOps Intelligence

All endpoints authenticate the caller via Supabase session cookies, verify tenant membership and role, and validate request payloads with `zod`.

## Error envelope
```json
{
  "error": {
    "code": "UNAUTHORIZED | FORBIDDEN | NOT_FOUND | VALIDATION_FAILED | CONFLICT | RATE_LIMITED | INTERNAL",
    "message": "Human-readable description",
    "details": {}
  }
}
```
Non-members requesting `/api/t/[tenant]/...` receive `404 NOT_FOUND` (not `403`) to avoid tenant enumeration.

---

## Phase 1 endpoints

### `POST /api/tenants`
Creates a new customer workspace. Caller becomes the initial `owner`.
- **Auth:** `platform_admin` only.
- **Request:**
  ```json
  {
    "name": "Acme Dental Supply",
    "slug": "acme-dental",
    "timezone": "America/New_York",
    "website": "https://acmedental.example.com"
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "id": "uuid",
    "name": "Acme Dental Supply",
    "slug": "acme-dental",
    "timezone": "America/New_York",
    "website": "https://acmedental.example.com"
  }
  ```
- **Errors:** `401`, `403`, `400 VALIDATION_FAILED`, `409 CONFLICT` (slug taken).

### `GET /api/t/[tenant]/invitations`
Lists workspace invitations (never returns `token_hash`).
- **Auth:** Active member with role `owner` or `admin`.
- **Response (`200 OK`):**
  ```json
  {
    "invitations": [
      {
        "id": "uuid",
        "email": "teammate@leadops.local",
        "role": "operator",
        "expires_at": "2027-01-08T18:00:00.000Z",
        "accepted_at": null,
        "revoked_at": null,
        "created_at": "2027-01-01T18:00:00.000Z"
      }
    ]
  }
  ```

### `POST /api/t/[tenant]/invitations`
Creates a single-use, 7-day invitation link. Only the SHA-256 hash is persisted; `invite_url` is returned once.
- **Auth:** `owner` (any role) or `admin` (`admin`, `manager`, `operator`, `viewer` only).
- **Request:**
  ```json
  {
    "email": "teammate@leadops.local",
    "role": "operator"
  }
  ```
- **Response (`201 Created`):**
  ```json
  {
    "invitation": {
      "id": "uuid",
      "email": "teammate@leadops.local",
      "role": "operator",
      "expires_at": "2027-01-08T18:00:00.000Z"
    },
    "invite_url": "http://localhost:3000/invite/<43-char-token>"
  }
  ```

### `GET /auth/callback`
Completes Supabase PKCE OAuth (`?code=...`) or magic link (`?token_hash=...&type=...`) sign-in and redirects to a validated relative `?next=` path.

---

## Phase 2 endpoints (CRM core)

### `GET /api/t/[tenant]/icp-configs`
Lists all immutable ICP configuration versions for the workspace, ordered by `config_key` and `version DESC`.
- **Auth:** Any active workspace member (`tenant.view`).

### `POST /api/t/[tenant]/icp-configs`
Publishes a new immutable ICP version (`v1` for a new `configKey`, or `v(N+1)` for an existing `configKey`) via `public.create_icp_version()`.
- **Auth:** `owner`, `admin`, or `manager` (`icp.edit`).
- **Validation:** `weights.industry + geography + size + roles + signals` must equal `100`.
- **Response (`201 Created`):** `{ "icp_config": { ... } }`

### `POST /api/t/[tenant]/imports/companies`
Validates (dry run) or commits a CSV import of companies, contacts, and optional leads with domain/email deduplication and non-destructive field merging.
- **Auth:** `owner`, `admin`, `manager`, or `operator` (`records.edit`).
- **Request:**
  ```json
  {
    "csv": "name,website,city,region,country,industry,employees,contact_name,contact_title,contact_email,contact_phone,contact_linkedin\n...",
    "mode": "dry_run | commit",
    "createLeads": true,
    "campaignId": "uuid | null"
  }
  ```
- **Response (`200 OK` for `dry_run`, `201 Created` for `commit`):** returns row counts, row-level validation errors, create vs merge counts, and (in dry run) up to 25 preview rows.
