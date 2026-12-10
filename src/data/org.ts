// The company as search engines see it: JSON-LD Organization on every page. Facts only from the site itself
// (footer, contacts page); keep in step with them.
import { SITE } from '../lib/url';

export const ORG_NAME = 'Zerde Business Solutions';

export const organization = {
  '@type': 'Organization',
  '@id': SITE + '/#organization',
  name: ORG_NAME,
  legalName: 'ТОО «Zerde Business Solutions»',
  url: SITE + '/',
  logo: SITE + '/og/logo.png',
  image: SITE + '/og/zbs.png',
  description: 'Системная интеграция и внедрение проектных IT решений',
  email: 'info@zbs.kz',
  telephone: '+7 727 313 27 20',
  taxID: '070340001645',
  contactPoint: [
    {
      '@type': 'ContactPoint',
      contactType: 'sales',
      telephone: '+7 727 313 27 20',
      email: 'info@zbs.kz',
      areaServed: 'KZ',
      availableLanguage: ['ru'],
    },
  ],
  address: [
    {
      '@type': 'PostalAddress',
      streetAddress: 'проспект Нұрсұлтан Назарбаев, 103, 7 этаж',
      addressLocality: 'Алматы',
      addressRegion: 'Алмалинский район',
      postalCode: 'A05H8D1',
      addressCountry: 'KZ',
    },
    {
      '@type': 'PostalAddress',
      streetAddress: 'проспект Мәңгілік Ел, здание 11/1, н.п. 601',
      addressLocality: 'Астана',
      addressRegion: 'район Есиль',
      postalCode: 'Z05K5H3',
      addressCountry: 'KZ',
    },
  ],
  sameAs: [
    'https://www.linkedin.com/company/zerde-business-solutions/',
    'https://www.instagram.com/zerdebusinesssolutions',
    'https://www.facebook.com/profile.php?id=61557672911027',
  ],
};
