import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

process.env.NEXT_PUBLIC_API_URL ??= 'http://localhost:3001/api/v1';
afterEach(() => cleanup());
