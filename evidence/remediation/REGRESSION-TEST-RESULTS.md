# CampusDesk Phase 5: Regression & Security Test Results

**Execution Date:** 2026-11-30  
**Runtime:** Node.js v24.14.1 (Windows 11 x64) / Chromium (Playwright)  
**Production Dependency Audit:** `npm audit --omit=dev` -> **0 vulnerabilities (Exit Code 0)**

---

## 1. Automated Verification Summary

| Command | Scope | Tests Passed | Tests Failed | Duration | Exit Code |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `npm run typecheck` | `@campusdesk/shared`, `@campusdesk/api`, `@campusdesk/web` | Pass | 0 | ~7s | `0` |
| `npm run build` | `tsc` + Vite production bundle | Pass | 0 | 2.65s | `0` |
| `npm run test:unit` | Unit tests (`tests/unit/**/*.test.ts`, 7 suites) | **46** | **0** | 0.8s | `0` |
| `npm run test:api` | API integration & security (`tests/api/**/*.test.ts`, 4 suites) | **27** | **0** | 4.61s | `0` |
| `npm run test:lab` | Isolated Lab comparative suite (`lab/tests/**/*.test.ts`) | **8** | **0** | 1.43s | `0` |
| `npm run test:security` | Phase 5 remediation regression (`tests/security/remediation-regression.test.ts`) | **5** | **0** | 1.95s | `0` |
| `npx playwright test tests/e2e/role-journeys.spec.ts` | Full 4-role E2E workflows & audit access | **2** | **0** | 13.9s | `0` |
| `npx playwright test tests/e2e/capture-evidence.spec.ts` | Phase 2.5 UI & security evidence capture | **1** | **0** | 14.6s | `0` |
| `npx playwright test tests/e2e/capture-lab-evidence.spec.ts` | Phase 3 Lab visual evidence capture | **1** | **0** | 8.4s | `0` |
| `npx playwright test tests/e2e/capture-vapt-evidence.spec.ts` | Phase 4 VAPT visual evidence capture | **1** | **0** | 8.2s | `0` |
| `npx playwright test tests/e2e/security-remediation.spec.ts` | Phase 5 attack-reproduction & 9-screenshot E2E | **1** | **0** | 11.2s | `0` |
| `npm audit --omit=dev` | Production dependency vulnerability audit | **0 vulns** | **0** | ~1.5s | `0` |

**Total Automated Checks Passed:** 92 test assertions + typecheck + build + dependency audit (100% pass rate, 0 failures, 0 skipped).
