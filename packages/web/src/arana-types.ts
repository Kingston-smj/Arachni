export const ARANA_DISCLAIMER = 'Not verified by Arachni’s team — confirm on the official page.';

export type DeadlineConfidence = 'confirmed' | 'reported' | 'unknown';

export interface AranaDeadline {
  text: string;
  confidence: DeadlineConfidence;
}

export interface AranaEvidence {
  url: string;
  quote?: string;
  retrievedAt?: string;
  extractor?: string;
  page?: number;
}

export interface AranaFind {
  id: string;
  name: string;
  university?: string;
  country?: string;
  field?: string;
  funding?: string;
  deadline?: AranaDeadline;
  fee?: string;
  officialUrl: string;
  evidence: AranaEvidence[];
  matchReason?: string;
  verifiedByArachni: false;
}

export interface AranaVerifyDetails {
  name?: string;
  university?: string;
  country?: string;
  field?: string;
  funding?: string;
  deadline?: AranaDeadline;
  fee?: string;
  officialUrl?: string;
}

export interface AranaEngineInfo {
  provider: 'xai' | 'gemini' | 'marin';
  model: string;
  liveSearch?: boolean;
}

export interface AranaFindResponse {
  mode: 'find';
  query: string;
  items: AranaFind[];
  notes: string[];
  engine: AranaEngineInfo;
  searchedAt: string;
  disclaimer: string;
}

export interface AranaVerifyResponse {
  mode: 'verify';
  verdict: 'read' | 'partial' | 'unreadable';
  details: AranaVerifyDetails;
  evidence: AranaEvidence[];
  notes: string[];
  engine: AranaEngineInfo | null;
  checkedAt: string;
  disclaimer: string;
}

export type AranaResponse = AranaFindResponse | AranaVerifyResponse;

export interface AranaConfigInfo {
  find: AranaEngineInfo | null;
  verify: AranaEngineInfo | null;
  ready: boolean;
  keyFiles: string[];
}
