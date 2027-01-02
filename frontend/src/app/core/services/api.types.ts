export type AdTier = 'free' | 'silver' | 'gold' | 'platinum';
export type AdStatus = 'draft' | 'pending_review' | 'published' | 'paused' | 'expired' | 'archived';
export type CommentStatus = 'pending' | 'approved' | 'rejected';
export type AdCategory = 'female' | 'male' | 'trans';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type MediaStatus = 'pending' | 'approved' | 'rejected';
export type ReportTarget = 'ad' | 'comment';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface Ad {
  id: string;
  model_id: string;
  model_display_name: string | null;
  title: string;
  description: string;
  services: Record<string, unknown>;
  tier: AdTier;
  premium_expires_at: string | null;
  expires_at: string | null;
  status: AdStatus;
  view_count: number;
  created_at: string;
  updated_at: string;
  country_code: string | null;
  city_id: string | null;
  city_name: string | null;
  city_slug: string | null;
  country_name: string | null;
  category: AdCategory | null;
  verified: boolean;
  cover_image_url: string | null;
  model_physical?: Record<string, unknown>;
}

export interface AdminAd extends Ad {
  model_email: string | null;
  model_phone_number: string | null;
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
  category: AdCategory;
  verification_status: VerificationStatus;
  verified: boolean;
  verified_at: string | null;
  age_verified_at: string | null;
  phone_number: string | null;
  phone_verified_at: string | null;
  physical: Record<string, unknown>;
  referral_code: string;
  referral_signups: number;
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

export interface LocationCity {
  id: string;
  slug: string;
  name_en: string;
  name_es: string;
}

export interface LocationCountry {
  code: string;
  name_en: string;
  name_es: string;
  cities: LocationCity[];
}

export interface ActiveLocation {
  category: AdCategory;
  country_code: string;
  city_slug: string;
  city_name_en: string;
  city_name_es: string;
  country_name_en: string;
  country_name_es: string;
}

export interface VerificationRequest {
  id: string;
  model_id: string;
  kind: string;
  status: 'pending' | 'approved' | 'rejected';
  reference_code: string;
  id_document_ref: string | null;
  selfie_ref: string | null;
  attestation_accepted: boolean;
  consent_version: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminVerificationRequest extends VerificationRequest {
  model_display_name: string | null;
  model_email: string | null;
  reviewed_by_admin_id: string | null;
}

export interface AdminModel {
  id: string;
  email: string;
  display_name: string;
  role: string;
  is_admin: boolean;
  category: AdCategory;
  verification_status: VerificationStatus;
  verified: boolean;
  verified_at: string | null;
  age_verified_at: string | null;
  phone_number: string | null;
  phone_verified_at: string | null;
  account_status: 'active' | 'suspended' | 'banned';
  suspended_at: string | null;
  suspension_reason: string | null;
  acquisition: Record<string, string>;
  referral_code: string;
  referred_by_model_id: string | null;
  referred_by_model_name: string | null;
  referral_signups: number;
  profile_ad_id: string | null;
  created_at: string;
}

export interface AdminStats {
  models_total: number;
  models_verified: number;
  ads_total: number;
  ads_published: number;
  ads_premium: number;
  ads_pending_review: number;
  ad_views_total: number;
  pending_comments: number;
  pending_media: number;
  pending_verifications: number;
  open_reports: number;
  new_contact_messages: number;
}

export type MediaProcessingStatus = 'queued' | 'processing' | 'processed' | 'failed';

export interface MediaItem {
  id: string;
  model_id: string;
  type: 'photo' | 'video';
  url: string;
  thumbnail_url: string | null;
  position: number;
  status: MediaStatus;
  processing_status: MediaProcessingStatus;
  processing_error: string | null;
  created_at: string;
}

export interface AdContact {
  phone_number: string | null;
}

export interface AdminMedia extends MediaItem {
  model_display_name: string | null;
  model_email: string | null;
}

export interface Report {
  id: string;
  target_type: ReportTarget;
  target_id: string;
  reason: string;
  details: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
  status: ReportStatus;
  resolution_note: string | null;
  reviewed_by_admin_id: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  target_context: string | null;
  owner_model_id?: string | null;
  owner_display_name?: string | null;
  owner_email?: string | null;
}

export interface AuditLogEntry {
  id: string;
  admin_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminDuplicateMediaGroup {
  perceptual_hash: string;
  count: number;
  items: AdminMedia[];
}

export type ContactCategory = 'premium' | 'verification' | 'report' | 'support' | 'account_deletion' | 'other';
export type ContactStatus = 'new' | 'read' | 'resolved';

export interface ContactMessage {
  id: string;
  category: ContactCategory;
  name: string;
  email: string;
  message: string;
  status: ContactStatus;
  reviewed_by_admin_id: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}
