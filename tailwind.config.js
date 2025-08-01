/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        success: {
          DEFAULT: '#10b981', // Standard green color
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
        },
        teal: {
          DEFAULT: '#00c9a7',
          50: '#e6f9f6',
          100: '#ccf3ed',
          200: '#99e7db',
          300: '#66dbc9',
          400: '#33cfb8',
          500: '#00c9a7',
          600: '#00a186',
          700: '#007964',
          800: '#005043',
          900: '#002821',
        },
        primary: {
          DEFAULT: '#492c84',
          50: '#eeebf4',
          100: '#ddd7e9',
          200: '#bbafd3',
          300: '#9987bd',
          400: '#775fa7',
          500: '#492c84',
          600: '#3a236a',
          700: '#2c1a4f',
          800: '#1d1135',
          900: '#0f091a',
        }
      },
      fontFamily: {
        sans: ['"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}