import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [{ ignores: ['**/*.js', '**/*.vue'] }, js.configs.recommended, ...ts.configs.recommended];
