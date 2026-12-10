// The 14 pages: site path (under the site base) <-> reference render file (under the reference base).
export const PAGES = [
  { id: 'home', path: '/', ref: 'Main.html' },
  { id: 'storage', path: '/solutions/storage/', ref: 's1-storage.html' },
  { id: 'personal-data', path: '/solutions/personal-data/', ref: 's2-personal-data.html' },
  { id: 'payment-security', path: '/solutions/payment-security/', ref: 's3-payment-security.html' },
  { id: 'information-security', path: '/solutions/information-security/', ref: 's4-information.html' },
  { id: 'servers', path: '/solutions/servers/', ref: 's5-servers.html' },
  { id: 'telecom', path: '/solutions/telecom/', ref: 's6-telecom.html' },
  { id: 'virtualization', path: '/solutions/virtualization/', ref: 's7-virtualization.html' },
  { id: 'datacenter', path: '/solutions/datacenter/', ref: 's8-datacenter.html' },
  { id: 'support', path: '/solutions/support/', ref: 's9-support.html' },
  { id: 'about', path: '/about/', ref: 'about.html' },
  { id: 'partners', path: '/partners/', ref: 'partners.html' },
  { id: 'contacts', path: '/contacts/', ref: 'contacts.html' },
  { id: 'privacy', path: '/privacy/', ref: 'policy.html' },
];

export const WIDTHS = [
  { w: 1440, h: 900 },
  { w: 1024, h: 768 },
  { w: 390, h: 844 },
];

// Known hot spots.
//  [selector, fraction, vhOffset, label] -> scrollY = docTop(el) + fraction * max(0, el.height - vh) + vhOffset * vh
//  ['pin', focusSelector, fraction, label] -> a scroll stop (pinset(): the focus section and its neighbours stand still
//    while the page scrolls through a spacer `.pinset__sp` as long as the travel). y0 = where the focus is centred in
//    the window (the stop begins); scrollY = y0 + fraction * travel (fraction < 0 or > 1: before / after the stop)
export const HOTSPOTS = {
  home: [
    ['#solutions', 0, -0.5, 'about→solutions seam (cubes line)'],
    ['pin', '#solutions', -0.15, 'Решения: approaching stop'],
    ['pin', '#solutions', 0, 'Решения stop: start'], ['pin', '#solutions', 0.25, 'Решения stop: 25%'],
    ['pin', '#solutions', 0.5, 'Решения stop: 50%'], ['pin', '#solutions', 0.75, 'Решения stop: 75%'],
    ['pin', '#solutions', 1, 'Решения stop: end'], ['pin', '#solutions', 1.15, 'Решения: leaving stop'],
    ['#clients', 0, 0, 'clients filter'],
  ],
  about: [
    ['pin', '#history', -0.15, 'Наш путь: approaching stop'],
    ['pin', '#history', 0, 'Наш путь stop: start'], ['pin', '#history', 0.5, 'Наш путь stop: 50%'],
    ['pin', '#history', 1, 'Наш путь stop: end'], ['pin', '#history', 1.15, 'Наш путь: leaving stop'],
    ['#clients', 0, 0, 'clients filter'],
    ['#certificates', 0, 0, 'certificates viewer'],
  ],
  partners: [['#vendors', 0, 0, 'partners filter']],
};

export const join = (base, p) => base.replace(/\/+$/, '') + (p.startsWith('/') ? p : '/' + p);
