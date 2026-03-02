/**
 * SubIQ API Client
 *
 * Communicates with the FastAPI backend.
 * In production, API_URL points to Railway deployment.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface ContractorSummary {
  id: string;
  name: string;
  primary_trade: string | null;
  address_city: string | null;
  address_state: string | null;
  subiq_score: number | null;
  subiq_confidence: string | null;
}

export interface ScoreBreakdown {
  score: number;
  weight: number;
  detail: string;
  data_quality: string;
}

export interface ContractorDetail {
  id: string;
  name: string;
  dba_names: string[] | null;
  primary_trade: string | null;
  address_street: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  phone: string | null;
  website: string | null;
  subiq_score: number | null;
  subiq_confidence: string | null;
  score_breakdown: Record<string, ScoreBreakdown> | null;
  score_updated_at: string | null;
  data_sources: string[] | null;
  is_verified: boolean;
}

export interface SearchResponse {
  results: ContractorSummary[];
  total: number;
  query: string;
}

export interface PlatformStats {
  total_contractors: number;
  scored_contractors: number;
  osha_inspections: number;
  states_covered: number;
}

async function fetchAPI<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error.detail || `API Error: ${res.status}`);
  }

  return res.json();
}

export const api = {
  search: (query: string, filters?: {
    state?: string;
    trade?: string;
    min_score?: number;
    limit?: number;
    offset?: number;
  }): Promise<SearchResponse> => {
    const params = new URLSearchParams({ q: query });
    if (filters?.state) params.set("state", filters.state);
    if (filters?.trade) params.set("trade", filters.trade);
    if (filters?.min_score) params.set("min_score", String(filters.min_score));
    if (filters?.limit) params.set("limit", String(filters.limit));
    if (filters?.offset) params.set("offset", String(filters.offset));
    return fetchAPI(`/api/v1/search?${params}`);
  },

  getContractor: (id: string): Promise<ContractorDetail> =>
    fetchAPI(`/api/v1/contractors/${id}`),

  getInspections: (id: string): Promise<{ inspections: any[] }> =>
    fetchAPI(`/api/v1/contractors/${id}/inspections`),

  getLicenses: (id: string): Promise<{ licenses: any[] }> =>
    fetchAPI(`/api/v1/contractors/${id}/licenses`),

  getStats: (): Promise<PlatformStats> =>
    fetchAPI("/api/v1/stats"),
};
