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
