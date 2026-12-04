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
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        modalPop: {
          '0%': { opacity: '0', transform: 'scale(0.965) translateY(8px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        slideInLeft: {
          '0%': { opacity: '0', transform: 'translateX(-18px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        toastIn: {
          '0%': { opacity: '0', transform: 'translateX(16px) scale(0.97)' },
          '100%': { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 180ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-up': 'fadeUp 220ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'modal-pop': 'modalPop 220ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in-left': 'slideInLeft 210ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in-right': 'slideInRight 220ms cubic-bezier(0.16, 1, 0.3, 1) both',
        'toast-in': 'toastIn 240ms cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
};
