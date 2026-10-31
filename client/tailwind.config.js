/** @type {import('tailwindcss').Config} */
// Palette and type follow the coco site: cool white, ink #0B1020, blue accent, navy dark mode.
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#2F6BFF', foreground: '#FFFFFF' },
        secondary: { DEFAULT: '#8D7BFF', foreground: '#FFFFFF' },
        success: '#16A34A',
        warning: '#D9A20B',
        danger: '#E5484D',
        background: '#FFFFFF',
        surface: '#FFFFFF',
        'dark-bg': '#090C15',
        'dark-surface': '#121726',
        border: 'rgba(15, 23, 42, 0.08)',
        muted: { DEFAULT: '#F4F7FC', foreground: '#5D6679' },
        card: { DEFAULT: '#FFFFFF', foreground: '#0B1020' },
        // cool neutrals tuned to ink #0B1020 / muted #5D6679
        slate: {
          50: '#F4F7FC',
          100: '#EBF0F8',
          200: '#E1E7F2',
          300: '#CBD3E3',
          400: '#98A1B5',
          500: '#5D6679',
          600: '#475066',
          700: '#2A3245',
          800: '#161C2E',
          900: '#0B1020',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Inter Tight"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 0 0 rgb(27 34 48 / 0.04)',
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.3s ease-out',
        bob: 'bob 6s ease-in-out infinite',
        shimmer: 'shimmer 8s ease-in-out infinite',
        marquee: 'marquee 38s linear infinite',
        ping2: 'ping2 2.4s ease-out infinite',
      },
      keyframes: {
        bob: { '50%': { transform: 'translateY(-14px)' } },
        shimmer: { '50%': { backgroundPosition: '100% 0' } },
        marquee: { to: { transform: 'translateX(calc(-50% - 6px))' } },
        ping2: { '70%, 100%': { boxShadow: '0 0 0 14px rgba(255,255,255,0)' } },
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
