import { FileImage, FileSpreadsheet, FileText, FileType2, Presentation } from 'lucide-react';
import { cn } from '@/lib/cn';

const MAP: Record<string, { icon: typeof FileText; tone: string }> = {
  pdf: { icon: FileType2, tone: 'bg-danger-soft text-danger' },
  png: { icon: FileImage, tone: 'bg-info-soft text-info' },
  jpg: { icon: FileImage, tone: 'bg-info-soft text-info' },
  jpeg: { icon: FileImage, tone: 'bg-info-soft text-info' },
  webp: { icon: FileImage, tone: 'bg-info-soft text-info' },
  xlsx: { icon: FileSpreadsheet, tone: 'bg-success-soft text-success' },
  csv: { icon: FileSpreadsheet, tone: 'bg-success-soft text-success' },
  pptx: { icon: Presentation, tone: 'bg-warning-soft text-warning' },
};

export function FileTypeIcon({ extension, size = 'md' }: { extension: string; size?: 'sm' | 'md' | 'lg' }) {
  const { icon: Icon, tone } = MAP[extension] ?? { icon: FileText, tone: 'bg-accent-soft text-accent-text' };
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center rounded-md', tone, size === 'sm' ? 'size-8' : size === 'lg' ? 'size-14' : 'size-10')}>
      <Icon aria-hidden className={size === 'lg' ? 'size-7' : 'size-[18px]'} />
      <span className="sr-only">{extension.toUpperCase()} file</span>
    </span>
  );
}
