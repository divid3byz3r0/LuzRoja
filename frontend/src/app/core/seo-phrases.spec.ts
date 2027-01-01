import { categoryModelsLabel, locationHeading, slugToTitle } from './seo-phrases';

describe('seo-phrases', () => {
  it('builds SFW category labels', () => {
    expect(categoryModelsLabel('female')).toBe('Women models');
    expect(categoryModelsLabel('male')).toBe('Men models');
    expect(categoryModelsLabel('trans')).toBe('Trans models');
  });

  it('builds localized location headings', () => {
    expect(locationHeading('female', 'Mexico City', 'Mexico')).toBe('Women models in Mexico City, Mexico');
    expect(locationHeading('trans', '', 'Honduras')).toBe('Trans models in Honduras');
    expect(locationHeading('male', '', '')).toBe('Men models');
  });

  it('humanizes city slugs as fallback names', () => {
    expect(slugToTitle('mexico-city')).toBe('Mexico City');
  });
});
