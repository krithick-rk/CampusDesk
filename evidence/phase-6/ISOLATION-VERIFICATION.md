# CampusDesk Phase 6: Vulnerable Lab Isolation Verification

**Verification Date:** 2026-11-30  
**Evidence Reference:** [`http-evidence/isolation-verification.json`](./http-evidence/isolation-verification.json)

| Isolation Control | Expected Behavior | Verified Result | Status |
| :--- | :--- | :--- | :---: |
| `CAMPUSDESK_LAB_MODE=true` gate | Lab fails closed if flag is missing or false | `loadLabConfig` threw `[LAB FATAL]` | **PASS** |
| Production environment ban | Lab refuses startup when `NODE_ENV=production` | `loadLabConfig` threw `[LAB FATAL]` | **PASS** |
| Loopback-only binding (`HOST === '127.0.0.1'`) | Lab refuses `0.0.0.0`, `localhost`, or LAN IPs | `loadLabConfig` threw `[LAB FATAL]` | **PASS** |
| Separate SQLite database | Lab uses `data/campusdesk-lab.db`; Secure uses `data/campusdesk-secure.db` | Verified in config & runtime logs | **PASS** |
| Separate cookies & secrets | Lab uses `campusdesk_lab_session`; Secure uses `campusdesk_session` | Verified in HTTP headers & config | **PASS** |
| No `/lab/*` routes on Secure API | Secure API returns `404` on `/lab/api/*` | `GET /lab/api/complaints/:id` -> `404` | **PASS** |
| Zero cross-imports | `apps/api/src` and `apps/web/src` do not import `lab/` | Source scan returned `0` matches | **PASS** |
