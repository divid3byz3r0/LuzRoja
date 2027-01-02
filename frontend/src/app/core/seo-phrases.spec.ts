import { categoryModelsLabel, locationHeading, slugToTitle } from './seo-phrases';

describe('seo-phrases', () => {
  it('builds SFW category labels', () => {
    expect(categoryModelsLabel('female')).toBe('Feminine Models');
    expect(categoryModelsLabel('male')).toBe('Masculine Models');
    expect(categoryModelsLabel('trans')).toBe('Trans Models');
  });

  it('builds localized location headings', () => {
    expect(locationHeading('female', 'Mexico City', 'Mexico')).toBe('Feminine Models in Mexico City, Mexico');
    expect(locationHeading('trans', '', 'Honduras')).toBe('Trans Models in Honduras');
    expect(locationHeading('male', '', '')).toBe('Masculine Models');
  });

  it('humanizes city slugs as fallback names', () => {
    expect(slugToTitle('mexico-city')).toBe('Mexico City');
  });
});
