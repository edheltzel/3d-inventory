export default {
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']], padding: 0 },
    maskable: { sizes: [512], padding: 0.25, resizeOptions: { background: '#7fd8ad' } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: '#7fd8ad' } },
  },
  images: ['public/logo.svg'],
};
