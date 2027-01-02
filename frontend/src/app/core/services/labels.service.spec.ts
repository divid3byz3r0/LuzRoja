import { LabelsService } from './labels.service';

describe('LabelsService', () => {
  const labels = new LabelsService();

  it('labels ad tiers', () => {
    expect(labels.tier('free')).toBe('Free');
    expect(labels.tier('silver')).toBe('Silver');
    expect(labels.tier('gold')).toBe('Gold');
    expect(labels.tier('platinum')).toBe('Platinum');
  });

  it('labels ad statuses including expired', () => {
    expect(labels.adStatus('draft')).toBe('Draft');
    expect(labels.adStatus('pending_review')).toBe('Pending review');
    expect(labels.adStatus('published')).toBe('Published');
    expect(labels.adStatus('paused')).toBe('Paused');
    expect(labels.adStatus('expired')).toBe('Expired');
    expect(labels.adStatus('archived')).toBe('Archived');
  });

  it('labels media and verification statuses', () => {
    expect(labels.mediaStatus('pending')).toBe('Pending review');
    expect(labels.mediaStatus('approved')).toBe('Approved');
    expect(labels.mediaStatus('rejected')).toBe('Rejected');
    expect(labels.verificationStatus('verified')).toBe('Verified');
    expect(labels.requestStatus('approved')).toBe('Approved');
    expect(labels.accountStatus('deleted')).toBe('Deleted');
  });
});
