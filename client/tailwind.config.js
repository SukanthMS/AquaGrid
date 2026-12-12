/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        navy: {
          900: '#09192F',
          800: '#0E2442',
          700: '#15325B',
        },
        aqua: {
          50: '#F0F9FF',
          100: '#E0F2FE',
          500: '#06B6D4',
          600: '#0284C7',
          700: '#0369A1',
        },
      },
    },
  },
  plugins: [],
};
