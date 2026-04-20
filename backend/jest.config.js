/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.js'],
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['lcov', 'text', 'clover'],
  collectCoverageFrom: [
    'routes/**/*.js',
    'middleware/**/*.js',
    'model/**/*.js',
    'models/**/*.js',
    '!**/node_modules/**',
  ],
  reporters: [
    'default',
    // Uncomment below and run: npm i -D jest-junit   to get JUnit XML for Jenkins
    // ['jest-junit', { outputDirectory: '.', outputName: 'junit.xml' }],
  ],
};
