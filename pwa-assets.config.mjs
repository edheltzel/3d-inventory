export default {
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']], padding: 0 },
    maskable: { sizes: [512], padding: 0.3, resizeOptions: { background: '#121212' } },
    apple: { sizes: [180], padding: 0.3, resizeOptions: { background: '#121212' } },
  },
  images: ['public/logo.svg'],
};
