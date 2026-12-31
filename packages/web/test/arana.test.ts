import { describe, expect, it } from 'vitest';
import { describeAranaConfig, handleAranaRequest, htmlToText, parseModelJson } from '../server/arana';
import { ARANA_DISCLAIMER } from '../src/arana-types';

const NOW = new Date('2026-12-31T10:00:00.000Z');

describe('Araña helpers', () => {
  it('parses JSON wrapped in markdown fences and prose', () => {
    const parsed = parseModelJson('Here you go:\n```json\n{"items": [], "notes": ["x"]}\n```');
    expect(parsed.items).toEqual([]);
    expect(parsed.notes).toEqual(['x']);
  });

  it('extracts readable text from HTML and drops scripts', () => {
    const text = htmlToText('<html><script>ignore()</script><body><h1>Fee</h1><p>Free &amp; open</p></body></html>');
    expect(text).toContain('Fee');
    expect(text).toContain('Free & open');
    expect(text).not.toContain('ignore()');
  });
});

describe('Araña provider defaults', () => {
  it('defaults Find and Verify to Marin when all keys exist', () => {
    const config = describeAranaConfig({ GEMINI_API_KEY: 'g', XAI_API_KEY: 'x', MARIN_API_KEY: 'm' });
    expect(config.find).toMatchObject({ provider: 'marin', liveSearch: false });
    expect(config.verify).toMatchObject({ provider: 'marin' });
  });

  it('falls back to Gemini then xAI for Find when Marin is missing', () => {
    expect(describeAranaConfig({ GEMINI_API_KEY: 'g', XAI_API_KEY: 'x' }).find).toMatchObject({
      provider: 'gemini',
      liveSearch: true,
    });
    expect(describeAranaConfig({ XAI_API_KEY: 'x' }).find).toMatchObject({ provider: 'xai', liveSearch: true });
  });
});

describe('Araña Gemini Interactions API', () => {
  it('parses model_output steps and uses interactive search tools', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain('/v1beta/interactions');
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          steps: [
            { type: 'thought', signature: 'x' },
            { type: 'model_output', content: [{ type: 'text', text: '{"items":[],"notes":[]}' }] },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch;

    const res = await handleAranaRequest(
      { mode: 'find', query: 'Norway' },
      { GEMINI_API_KEY: 'g', ARANA_FIND_PROVIDER: 'gemini' },
      fakeFetch,
      NOW,
    );
    expect(capturedBody).toMatchObject({
      model: 'gemini-4-hydrogen',
      store: false,
      tools: [{ type: 'google_search' }],
    });
    if (res.mode !== 'find') throw new Error('wrong mode');
    expect(res.engine).toMatchObject({ provider: 'gemini', model: 'gemini-4-hydrogen', liveSearch: true });
  });
});

describe('Araña find', () => {
  it('returns unverified cards with sources from an xAI reply', async () => {
    const llmReply = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [
                {
                  name: 'Norway Excellence Scholarship',
                  university: 'Example University',
                  country: 'Norway',
                  field: 'Engineering',
                  funding: 'Full tuition and stipend',
                  deadline: { text: '1 March 2027', confidence: 'confirmed' },
                  fee: 'None',
                  officialUrl: 'https://example.edu/scholarship',
                  evidence: [{ url: 'https://example.edu/scholarship', quote: 'Applications close 1 March 2027.' }],
                  matchReason: 'Fully funded engineering master’s in Norway.',
                },
              ],
              notes: [],
            }),
          },
        },
      ],
    };
    const fakeFetch = (async (input: RequestInfo | URL) => {
      expect(String(input)).toContain('api.x.ai');
      return new Response(JSON.stringify(llmReply), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

    const res = await handleAranaRequest({ mode: 'find', query: 'Norway' }, { XAI_API_KEY: 'test' }, fakeFetch, NOW);
    expect(res.mode).toBe('find');
    if (res.mode !== 'find') throw new Error('wrong mode');
    expect(res.disclaimer).toBe(ARANA_DISCLAIMER);
    expect(res.engine).toMatchObject({ provider: 'xai', liveSearch: true });
    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.verifiedByArachni).toBe(false);
    expect(res.items[0]?.evidence[0]?.retrievedAt).toBe(NOW.toISOString());
  });
});

describe('Araña verify', () => {
  it('fetches a page and returns quoted evidence through Marin', async () => {
    const html =
      '<html><body><h1>Example Scholarship</h1><p>Applications are free and close on 15 April 2027.</p>' +
      '<p>Open to international students applying for the MSc Engineering programme.</p></body></html>';
    const marinReply = {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            verdict: 'read',
            details: {
              name: 'Example Scholarship',
              country: 'Norway',
              funding: 'not stated on source',
              deadline: { text: '15 April 2027', confidence: 'confirmed' },
              fee: 'Free',
              officialUrl: 'https://example.edu/scholarship',
            },
            evidence: [{ quote: 'Applications are free and close on 15 April 2027.' }],
            notes: [],
          }),
        },
      ],
    };
    const fakeFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://example.edu/scholarship') {
        return new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
      }
      expect(url).toContain('fabric.marin.io');
      return new Response(JSON.stringify(marinReply), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

    const res = await handleAranaRequest(
      { mode: 'verify', url: 'https://example.edu/scholarship' },
      { MARIN_API_KEY: 'test' },
      fakeFetch,
      NOW,
    );
    expect(res.mode).toBe('verify');
    if (res.mode !== 'verify') throw new Error('wrong mode');
    expect(res.verdict).toBe('read');
    expect(res.details.fee).toBe('Free');
    expect(res.evidence[0]).toMatchObject({
      url: 'https://example.edu/scholarship',
      extractor: 'fetch',
      retrievedAt: NOW.toISOString(),
      quote: 'Applications are free and close on 15 April 2027.',
    });
    expect(res.engine).toMatchObject({ provider: 'marin' });
    expect(res.disclaimer).toBe(ARANA_DISCLAIMER);
  });

  it('reports unreadable sources without calling a model', async () => {
    const fakeFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://example.edu/blocked') return new Response('Forbidden', { status: 403 });
      return new Response('', { status: 503 });
    }) as typeof fetch;

    const res = await handleAranaRequest(
      { mode: 'verify', url: 'https://example.edu/blocked' },
      { MARIN_API_KEY: 'test' },
      fakeFetch,
      NOW,
    );
    if (res.mode !== 'verify') throw new Error('wrong mode');
    expect(res.verdict).toBe('unreadable');
    expect(res.engine).toBeNull();
    expect(res.notes.some((n) => n.includes('Paste the page text'))).toBe(true);
  });

  it('uses pasted text when no URL fetch is possible', async () => {
    const marinReply = {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            verdict: 'partial',
            details: { name: 'Pasted Scholarship', fee: 'not stated on source' },
            evidence: [{ quote: 'Deadline: 1 June 2027' }],
            notes: ['Fee not mentioned.'],
          }),
        },
      ],
    };
    const fakeFetch = (async () => new Response(JSON.stringify(marinReply), { status: 200 })) as typeof fetch;
    const res = await handleAranaRequest(
      { mode: 'verify', text: 'Pasted Scholarship. Deadline: 1 June 2027.' },
      { MARIN_API_KEY: 'test' },
      fakeFetch,
      NOW,
    );
    if (res.mode !== 'verify') throw new Error('wrong mode');
    expect(res.verdict).toBe('partial');
    expect(res.evidence[0]?.extractor).toBe('user-text');
    expect(res.details.name).toBe('Pasted Scholarship');
  });
});
