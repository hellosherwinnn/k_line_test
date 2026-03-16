/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: '#081120',
        emerald: '#52d3a7',
        coral: '#ff7a85',
        brass: '#d1ad74',
        sage: '#83b5a1',
        ember: '#df8b68',
        olive: '#6f7d58',
      },
      fontFamily: {
        body: ['"Manrope"', 'sans-serif'],
        display: ['"Sora"', 'sans-serif'],
      },
      boxShadow: {
        glass:
          '0 28px 90px rgba(4, 10, 25, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
        glow: '0 0 0 1px rgba(209, 173, 116, 0.16), 0 18px 44px rgba(209, 173, 116, 0.14)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
          '50%': { transform: 'translate3d(0, -16px, 0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        float: 'float 14s ease-in-out infinite',
        shimmer: 'shimmer 2.8s linear infinite',
      },
    },
  },
  plugins: [],
}
