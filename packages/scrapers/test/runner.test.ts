import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SourceEntry, SourceRegistry } from '@arachni/schema';
import { runChecks } from '../src/runner';

function registryFor(source: Partial<SourceEntry> = {}): SourceRegistry {
  return {
    userAgent: 'ArachniBot/0.1 (+https://example.org)',
    requestTimeoutMs: 1000,
    minDelayMsBetweenRequests: 0,
    sources: [
      {
        id: 'demo',
        programmeId: 'demo',
        url: 'https://example.org/page',
        adapter: 'link-only',
        enabled: true,
        note: '',
        ...source,
      },
    ],
  };
}

function html(body: string): Response {
  return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('runChecks robots fallbacks', () => {
  it('does one verification read when robots.txt refuses access', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/robots.txt')) return new Response('', { status: 403 });
      return html('<html><body>Live page</body></html>');
    });
    vi.stubGlobal('fetch', fetchMock);

    const [result] = await runChecks({ registry: registryFor() });

    expect(result!.status).toBe('manual');
    expect(result!.robotsAllowed).toBe(false);
    expect(result!.linkAlive).toBe(true);
    expect(result!.notes).toContain('checked once anyway');
    expect(fetchMock.mock.calls.some(([url]) => String(url) === 'https://example.org/page')).toBe(true);
  });

  it('uses a robots-allowed equivalent URL before bypassing robots.txt', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/robots.txt')) {
        return new Response('User-agent: *\nDisallow: /page$\n', { status: 200 });
      }
      if (url === 'https://example.org/page/') return html('<html><body>Live page</body></html>');
      return new Response('<html><body>Not found</body></html>', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const [result] = await runChecks({ registry: registryFor() });

    expect(result!.status).toBe('manual');
    expect(result!.robotsAllowed).toBe(true);
    expect(result!.notes).toContain('robots-allowed equivalent URL');
    expect(fetchMock.mock.calls.some(([url]) => String(url) === 'https://example.org/page/')).toBe(true);
  });

  it('uses fallbackUrl when the primary page returns an error', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /\n', { status: 200 });
      if (url === 'https://example.org/page') return new Response('Forbidden', { status: 403 });
      if (url === 'https://example.org/fallback') return html('<html><body>Alternative page</body></html>');
      return new Response('Not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const [result] = await runChecks({
      registry: registryFor({ fallbackUrl: 'https://example.org/fallback' }),
    });

    expect(result!.status).toBe('manual');
    expect(result!.httpStatus).toBe(200);
    expect(result!.linkAlive).toBe(true);
    expect(result!.notes).toContain('fallback URL');
    expect(fetchMock.mock.calls.some(([url]) => String(url) === 'https://example.org/fallback')).toBe(true);
  });
});
