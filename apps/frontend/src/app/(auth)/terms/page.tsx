import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthHeading } from '@/features/auth/AuthHeading';

export const metadata: Metadata = { title: 'Terms of use' };

const TERMS = [
  ['Your content', 'You keep ownership of everything you upload. Your workspace administrators control who can access it.'],
  ['Acceptable use', 'Do not upload malware, unlawful material, or content you do not have the right to share.'],
  ['Security', 'Keep your password private. We store it only as an Argon2id hash and never ask for it by email.'],
  ['Activity records', 'Sign-ins, uploads, downloads and administrative changes are recorded for security and audit purposes.'],
] as const;

export default function TermsPage() {
  return (
    <article>
      <AuthHeading title="Terms of use" description="The short version of how this workspace works." />
      <dl className="space-y-5">
        {TERMS.map(([title, body]) => (
          <div key={title}>
            <dt className="font-medium">{title}</dt>
            <dd className="mt-1 text-[15px] text-ink-2">{body}</dd>
          </div>
        ))}
      </dl>
      <Link href="/register" className="mt-8 inline-block text-sm font-medium text-accent-text hover:underline">
        Back to registration
      </Link>
    </article>
  );
}
