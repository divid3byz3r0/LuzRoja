import { AdCategory } from './services/api.types';

export function categoryModelsLabel(category: AdCategory | null | undefined): string {
  switch (category) {
    case 'male':
      return $localize`:@@seo.categoryMen:Masculine Models`;
    case 'trans':
      return $localize`:@@seo.categoryTrans:Trans Models`;
    default:
      return $localize`:@@seo.categoryWomen:Feminine Models`;
  }
}

export function inLocationPhrase(): string {
  return $localize`:@@seo.in:in`;
}

export function locationHeading(
  category: AdCategory | null | undefined,
  cityName: string | null | undefined,
  countryName: string | null | undefined
): string {
  const label = categoryModelsLabel(category);
  const city = (cityName || '').trim();
  const country = (countryName || '').trim();
  const place = city && country ? `${city}, ${country}` : city || country;
  return place ? `${label} ${inLocationPhrase()} ${place}` : label;
}

export function slugToTitle(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
