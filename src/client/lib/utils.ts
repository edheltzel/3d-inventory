import { createCn } from 'cn/config';

export const cn = createCn({
  extend: {
    theme: {
      text: ['2xs', 'label', 'figure'],
      shadow: ['pane', 'pill', 'pill-ink', 'hairline', 'float'],
      radius: ['dock'],
    },
  },
});
