import robotsParser from 'robots-parser';

export interface RobotsDecision {
  allowed: boolean;
  reason: string;
}

export interface RobotsCache {
  check(url: string): Promise<RobotsDecision>;
}

interface RobotsLoad {
  robots: ReturnType<typeof robotsParser> | null;
  reason: string;
  /** True when robots.txt could not be read, so we fail closed. */
  denyAll?: boolean;
}

/**
 * robots.txt gate. Rules:
 *  - 2xx robots.txt       -> obey it (group "*", matched with our bot token)
 *  - 404 / 410            -> no robots.txt, fetching allowed
 *  - 401 / 403            -> treated as "keep out" (fail closed)
 *  - network error / 5xx  -> fail closed (do not fetch) and tell the user to open manually
 *  - 3xx                  -> followed by fetch()
 */
export function createRobotsCache(userAgent: string, timeoutMs: number): RobotsCache {
  const token = botToken(userAgent);
  const cache = new Map<string, Promise<RobotsLoad>>();

  async function load(origin: string): Promise<RobotsLoad> {
    const robotsUrl = `${origin}/robots.txt`;
    let lastError = '';
    // One polite retry for transient network/timeout/5xx failures.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchWithTimeout(robotsUrl, userAgent, timeoutMs);
        if (res.status >= 200 && res.status < 300) {
          const body = await res.text();
          return { robots: robotsParser(robotsUrl, body), reason: `robots.txt ${res.status}` };
        }
        if (res.status === 404 || res.status === 410) {
          return { robots: null, reason: `no robots.txt (${res.status})` };
        }
        if (res.status === 401 || res.status === 403) {
          return {
            robots: null,
            reason: `robots.txt refused access (HTTP ${res.status}) — treated as keep-out`,
            denyAll: true,
          };
        }
        lastError = `robots.txt unavailable (HTTP ${res.status})`;
        if (res.status < 500) break; // only 5xx is worth retrying
      } catch (err) {
        lastError = `robots.txt unreachable (${errorMessage(err)})`;
      }
    }
    return { robots: null, reason: lastError, denyAll: true };
  }

  return {
    async check(url: string): Promise<RobotsDecision> {
      const origin = new URL(url).origin;
      let pending = cache.get(origin);
      if (!pending) {
        pending = load(origin);
        cache.set(origin, pending);
      }
      const entry = await pending;
      if (entry.denyAll) return { allowed: false, reason: entry.reason };
      if (!entry.robots) return { allowed: true, reason: entry.reason };
      const ok = entry.robots.isAllowed(url, token);
      return {
        allowed: ok !== false,
        reason: ok === false ? `Disallowed by robots.txt for "${token}"` : `Allowed by robots.txt for "${token}"`,
      };
    },
  };
}

/** "ArachniBot/0.1 (+https://…)" -> "ArachniBot" */
export function botToken(userAgent: string): string {
  return userAgent.split(/[\s/]/)[0] || 'ArachniBot';
}

export async function fetchWithTimeout(url: string, userAgent: string, timeoutMs: number): Promise<Response> {
  return fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'user-agent': userAgent,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
      'accept-language': 'en-GB,en;q=0.9',
    },
  });
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as { cause?: unknown }).cause;
    const causeCode = cause && typeof cause === 'object' && 'code' in cause ? String((cause as { code: unknown }).code) : '';
    if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'timed out';
    return causeCode || err.message;
  }
  return String(err);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
