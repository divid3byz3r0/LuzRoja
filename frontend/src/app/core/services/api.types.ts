export type AdTier = 'free' | 'silver' | 'gold' | 'platinum';
export type AdStatus = 'draft' | 'published' | 'paused' | 'archived';

export interface Ad {
  id: string;
  model_id: string;
  title: string;
  description: string;
  services: Record<string, unknown>;
  tier: AdTier;
  premium_expires_at: string | null;
  status: AdStatus;
  view_count: number;
  created_at: string;
  updated_at: string;
}

export interface RankedAdsResponse {
  items: Ad[];
  total: number;
  page: number;
  pageSize: number;
}
