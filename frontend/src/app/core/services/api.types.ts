export type AdTier = 'free' | 'silver' | 'gold' | 'platinum';
export type AdStatus = 'draft' | 'published' | 'paused' | 'archived';
export type CommentStatus = 'pending' | 'approved' | 'rejected';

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

export interface CurrentUser {
  id: string;
  firebase_uid: string;
  email: string;
  display_name: string;
  role: string;
  is_admin: boolean;
}

export interface PremiumGrant {
  id: string;
  ad_id: string;
  granted_by_admin_id: string;
  tier: AdTier;
  duration_days: number;
  proof_reference: string | null;
  notes: string | null;
  starts_at: string;
  expires_at: string;
  created_at: string;
}

export interface Comment {
  id: string;
  ad_id: string;
  model_id: string | null;
  author_name: string | null;
  body: string;
  status: CommentStatus;
  created_at: string;
}
