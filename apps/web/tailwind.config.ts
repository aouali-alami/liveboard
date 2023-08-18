import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // The interface stays neutral so that people's colours carry the meaning.
        paper: '#EEF1F4',
        lane: '#E1E6EB',
        card: '#FFFFFF',
        ink: '#18212B',
        muted: '#5A6672',
        line: '#C9D1D9',
        live: '#0B7A5E',
        danger: '#B3261E',
        focus: '#2456D6',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(24, 33, 43, 0.08), 0 1px 2px rgba(24, 33, 43, 0.06)',
        lifted: '0 12px 24px -6px rgba(24, 33, 43, 0.28)',
      },
    },
  },
  plugins: [],
} satisfies Config;
