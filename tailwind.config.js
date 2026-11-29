/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slatebg: '#0F172A',
        surfacelow: '#0B1120',
        surface: '#1E293B',
        surfacevar: '#273549',
        outline: '#334155',
        skyaccent: '#38BDF8',
        skycontainer: '#0C4A6E',
        skytext: '#BAE6FD',
        emeraldaccent: '#34D399',
        emeraldcontainer: '#064E3B',
        emeraldtext: '#A7F3D0',
        amberaccent: '#FBBF24',
        ambercontainer: '#451A03',
        ambertext: '#FDE68A',
        coralaccent: '#F87171',
        coralcontainer: '#450A0A',
        coraltext: '#FECACA',
        tagbg: '#3B1D74',
        tagtext: '#DDD6FE',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
