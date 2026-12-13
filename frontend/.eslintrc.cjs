module.exports = {
    root: true,
    env: { browser: true, es2022: true },
    parser: '@typescript-eslint/parser',
    parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
    plugins: ['@typescript-eslint', 'react-hooks'],
    ignorePatterns: ['dist', 'node_modules', 'public', 'e2e', '*.config.*'],
    rules: {
        'no-debugger': 'error',
        'no-eval': 'error',
        'no-implied-eval': 'error',
        'react-hooks/rules-of-hooks': 'error',
    },
};
