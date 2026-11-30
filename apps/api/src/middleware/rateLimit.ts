import {
  LOGIN_MAX_EMAIL_IP_FAILURES,
  LOGIN_MAX_IP_ATTEMPTS,
  LOGIN_RATE_LIMIT_WINDOW_MS,
} from '../config/security.js';

export interface RateLimitConfig {
  windowMs?: number;
  maxEmailIpFailures?: number;
  maxIpAttempts?: number;
}

export class LoginRateLimiter {
  private readonly windowMs: number;
  private readonly maxEmailIpFailures: number;
  private readonly maxIpAttempts: number;
  private readonly ipAttempts = new Map<string, number[]>();
  private readonly emailIpFailures = new Map<string, number[]>();

  constructor(config?: RateLimitConfig) {
    this.windowMs = config?.windowMs ?? LOGIN_RATE_LIMIT_WINDOW_MS;
    this.maxEmailIpFailures =
      config?.maxEmailIpFailures ?? LOGIN_MAX_EMAIL_IP_FAILURES;
    this.maxIpAttempts = config?.maxIpAttempts ?? LOGIN_MAX_IP_ATTEMPTS;
  }

  private pruneWindow(timestamps: number[], nowMs: number): number[] {
    const cutoff = nowMs - this.windowMs;
    return timestamps.filter((ts) => ts > cutoff);
  }

  private cleanupIfOversized(map: Map<string, number[]>, nowMs: number): void {
    if (map.size < 2000) {
      return;
    }
    for (const [key, list] of map.entries()) {
      const pruned = this.pruneWindow(list, nowMs);
      if (pruned.length === 0) {
        map.delete(key);
      } else {
        map.set(key, pruned);
      }
    }
  }

  checkAndConsumeIpAttempt(
    ip: string,
    normalizedEmail: string | null,
    nowMs: number,
  ): { allowed: true } | { allowed: false; retryAfterSeconds: number; reason: 'ip_limit' | 'email_ip_limit' } {
    this.cleanupIfOversized(this.ipAttempts, nowMs);
    this.cleanupIfOversized(this.emailIpFailures, nowMs);

    const ipList = this.pruneWindow(this.ipAttempts.get(ip) ?? [], nowMs);
    if (ipList.length >= this.maxIpAttempts) {
      this.ipAttempts.set(ip, ipList);
      const oldest = ipList[0] ?? nowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - nowMs) / 1000),
      );
      return { allowed: false, retryAfterSeconds, reason: 'ip_limit' };
    }

    if (normalizedEmail !== null) {
      const compositeKey = `${ip}|${normalizedEmail}`;
      const failureList = this.pruneWindow(
        this.emailIpFailures.get(compositeKey) ?? [],
        nowMs,
      );
      if (failureList.length >= this.maxEmailIpFailures) {
        this.emailIpFailures.set(compositeKey, failureList);
        const oldest = failureList[0] ?? nowMs;
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((oldest + this.windowMs - nowMs) / 1000),
        );
        return { allowed: false, retryAfterSeconds, reason: 'email_ip_limit' };
      }
    }

    ipList.push(nowMs);
    this.ipAttempts.set(ip, ipList);
    return { allowed: true };
  }

  recordFailure(ip: string, normalizedEmail: string, nowMs: number): void {
    const compositeKey = `${ip}|${normalizedEmail}`;
    const list = this.pruneWindow(
      this.emailIpFailures.get(compositeKey) ?? [],
      nowMs,
    );
    list.push(nowMs);
    this.emailIpFailures.set(compositeKey, list);
  }

  clearFailures(ip: string, normalizedEmail: string): void {
    this.emailIpFailures.delete(`${ip}|${normalizedEmail}`);
  }
}
