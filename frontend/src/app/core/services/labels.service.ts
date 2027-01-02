import { Injectable } from '@angular/core';
import { AdCategory, AdStatus, AdTier, VerificationStatus } from './api.types';

@Injectable({ providedIn: 'root' })
export class LabelsService {
  tier(tier: AdTier): string {
    switch (tier) {
      case 'free':
        return $localize`:@@tier.free:Free`;
      case 'silver':
        return $localize`:@@tier.silver:Silver`;
      case 'gold':
        return $localize`:@@tier.gold:Gold`;
      case 'platinum':
        return $localize`:@@tier.platinum:Platinum`;
      default:
        return tier;
    }
  }

  category(category: AdCategory): string {
    switch (category) {
      case 'female':
        return $localize`:@@categoryLabel.female:Woman`;
      case 'male':
        return $localize`:@@categoryLabel.male:Man`;
      case 'trans':
        return $localize`:@@categoryLabel.trans:Trans`;
      default:
        return category;
    }
  }

  adStatus(status: AdStatus): string {
    switch (status) {
      case 'draft':
        return $localize`:@@adStatus.draft:Draft`;
      case 'pending_review':
        return $localize`:@@adStatus.pendingReview:Pending review`;
      case 'published':
        return $localize`:@@adStatus.published:Published`;
      case 'paused':
        return $localize`:@@adStatus.paused:Paused`;
      case 'expired':
        return $localize`:@@adStatus.expired:Expired`;
      case 'archived':
        return $localize`:@@adStatus.archived:Archived`;
      default:
        return status;
    }
  }

  verificationStatus(status: VerificationStatus): string {
    switch (status) {
      case 'unverified':
        return $localize`:@@verificationStatus.unverified:Unverified`;
      case 'pending':
        return $localize`:@@verificationStatus.pending:Pending`;
      case 'verified':
        return $localize`:@@verificationStatus.verified:Verified`;
      case 'rejected':
        return $localize`:@@verificationStatus.rejected:Rejected`;
      default:
        return status;
    }
  }

  accountStatus(status: string): string {
    switch (status) {
      case 'active':
        return $localize`:@@accountStatus.active:Active`;
      case 'suspended':
        return $localize`:@@accountStatus.suspended:Suspended`;
      case 'banned':
        return $localize`:@@accountStatus.banned:Banned`;
      case 'deleted':
        return $localize`:@@accountStatus.deleted:Deleted`;
      default:
        return status;
    }
  }

  mediaStatus(status: string): string {
    switch (status) {
      case 'pending':
        return $localize`:@@mediaStatus.pending:Pending review`;
      case 'approved':
        return $localize`:@@mediaStatus.approved:Approved`;
      case 'rejected':
        return $localize`:@@mediaStatus.rejected:Rejected`;
      default:
        return status;
    }
  }

  requestStatus(status: string): string {
    switch (status) {
      case 'pending':
        return $localize`:@@requestStatus.pending:Pending`;
      case 'approved':
        return $localize`:@@requestStatus.approved:Approved`;
      case 'rejected':
        return $localize`:@@requestStatus.rejected:Rejected`;
      default:
        return status;
    }
  }
}
