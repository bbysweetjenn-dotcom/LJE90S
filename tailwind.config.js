/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#05070F',
        brand: {
          DEFAULT: '#2563EB',
          light: '#38BDF8',
          dark: '#1D4ED8',
        },
      },
    },
  },
  plugins: [],
};
