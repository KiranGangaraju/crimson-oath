import type { Metadata } from 'next';
import { CategoriesManager } from '@/features/documents/CategoriesManager';

export const metadata: Metadata = { title: 'Categories' };

export default function CategoriesPage() {
  return <CategoriesManager />;
}
