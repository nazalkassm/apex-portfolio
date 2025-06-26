module.exports = {
  extends: [
    './base.js',
    'next/core-web-vitals',
    'plugin:@next/next/recommended',
  ],
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react/prop-types': 'off',
  },
};
