const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        canvas: v('canvas'),
        surface: v('surface'),
        sunken: v('sunken'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        brand: { DEFAULT: v('brand'), soft: v('brand-soft'), on: v('on-brand') },
        accent: { DEFAULT: v('accent'), soft: v('accent-soft'), on: v('on-accent'), ink: v('accent-ink') },
        ok: { DEFAULT: v('ok'), soft: v('ok-soft') },
        warn: { DEFAULT: v('warn'), soft: v('warn-soft') },
        bad: { DEFAULT: v('bad'), soft: v('bad-soft') },
        info: { DEFAULT: v('info'), soft: v('info-soft') },
      },
      fontFamily: { sans: ['Archivo', 'system-ui', 'sans-serif'] },
      borderRadius: { none: '0', sm: '1px', DEFAULT: '2px', md: '2px', lg: '3px', xl: '3px', '2xl': '4px', '3xl': '4px', full: '9999px' },
      boxShadow: { card: 'none' },
      keyframes: { shimmer: { to: { backgroundPosition: '-200% 0' } }, ping2: { '75%,100%': { transform: 'scale(2.2)', opacity: '0' } } },
      animation: { shimmer: 'shimmer 1.4s linear infinite', ping2: 'ping2 1.8s cubic-bezier(0,0,.2,1) infinite' },
    },
  },
  plugins: [],
};
