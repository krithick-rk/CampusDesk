# CampusDesk Phase 6: Findings and Limitations

**Assessment Date:** 2026-11-30  

## 1. Security Findings Summary
- **Secure CampusDesk Application (`127.0.0.1:4000` & `127.0.0.1:5173`):** **0 Critical, 0 High, 0 Medium, 0 Low** unresolved security findings across all tested controls. All five Phase 4 VAPT attack vectors (`CD-LAB-01` through `CD-LAB-05`) are effectively prevented.
- **Intentionally Vulnerable Lab (`127.0.0.1:4001`):** All five academic demonstration vulnerabilities (`CD-LAB-01` through `CD-LAB-05`) remain intentionally reproducible and strictly isolated behind loopback and startup gates.

## 2. Documented Design Limitations (Non-Findings)
1. **Authentication Timing Parity:** While `verifyDummyPassword` executes async `scrypt` for unknown and suspended accounts to prevent gross early-return timing leaks, exact constant-time execution across Node.js event-loop scheduling, HTTP framing, and SQLite lookups is not mathematically guaranteed. This is mitigated in practice by `LoginRateLimiter` (`5` failures per email+IP / `20` attempts per IP per `60s`).
2. **In-Memory Rate Limiter State:** `LoginRateLimiter` stores sliding-window counters in memory per Node.js process, which is appropriate for the single-instance local deployment architecture. Multi-instance horizontal scaling would require a shared store (e.g., Redis).
3. **Plain-Text Complaint Rendering:** Complaints and comments are treated strictly as plain text (zero rich-text HTML rendering). If rich-text formatting were ever introduced in future versions, a maintained allowlist sanitizer (e.g., DOMPurify) would be required alongside CSP.
4. **Local TLS vs. Localhost HTTP Dev Mode:** In local development (`127.0.0.1`), `Secure` cookie flag and HSTS are conditional on TLS (`isTls`), which is standard for local loopback testing while enforced when TLS is enabled (`npm run start:https`).
