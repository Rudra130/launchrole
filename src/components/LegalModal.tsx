import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { enableDialogLightDismissFallback } from '../utils/format';

export type LegalDocId = 'privacy' | 'terms' | 'refunds' | 'contact';

interface LegalModalProps {
  doc: LegalDocId | null;
  onClose: () => void;
}

const LEGAL_COPY: Record<LegalDocId, { title: string; updated: string; sections: { heading: string; body: string }[] }> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Effective December 25, 2026',
    sections: [
      {
        heading: 'Information we collect',
        body: 'When you sign up on jobsforgeeks.in, we collect your email address and display name via Supabase Auth. We store your saved jobs, application notes, and job alert filters securely in Supabase Postgres with Row Level Security.',
      },
      {
        heading: 'Payments',
        body: 'Payments are processed securely by Razorpay. JobsForGeeks never sees, stores, or logs your card numbers, UPI PIN, or netbanking credentials.',
      },
      {
        heading: 'How we use your data',
        body: 'We use your information solely to provide account sign-in, sync your saved jobs and alerts, deliver purchased Pro features, and send requested transactional receipts. We do not sell user data.',
      },
      {
        heading: 'Data deletion',
        body: 'You can delete saved jobs and alerts anytime from your account, or email support@jobsforgeeks.in to permanently delete your profile.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    updated: 'Effective December 25, 2026',
    sections: [
      {
        heading: 'What we do',
        body: 'JobsForGeeks (jobsforgeeks.in) collects public tech and AI job listings from fresher to manager level, plus optional paid tracking tools and employer job posts.',
      },
      {
        heading: 'Applying to jobs',
        body: 'Apply links take you directly to each company career page or job portal. We do not represent those employers and cannot guarantee interviews or offers.',
      },
      {
        heading: 'Pricing',
        body: 'Pro Candidate access is ₹149/month or ₹1,499/year. Featured employer posts are a one-time ₹999 fee for 30 days pinned at the top, after review.',
      },
      {
        heading: 'Fair use',
        body: 'Do not scrape, resell, or redistribute our listings in bulk, and do not submit fake or misleading job posts.',
      },
    ],
  },
  refunds: {
    title: 'Refund & Cancellation Policy',
    updated: 'Effective December 25, 2026',
    sections: [
      {
        heading: 'Canceling Pro',
        body: 'Email support@jobsforgeeks.in anytime before your renewal date to cancel. You keep full access until the end of your paid period.',
      },
      {
        heading: 'When we refund',
        body: 'We issue a full refund if you were charged twice, a payment did not unlock Pro, or you bought by mistake and write to us within 48 hours (before exporting listings). Refunds return to your original payment method via Razorpay in 5–7 business days.',
      },
      {
        heading: 'Featured job posts',
        body: 'If your listing is rejected during review, we refund it in full within 5–7 business days. Once approved and live, featured posts are non-refundable.',
      },
    ],
  },
  contact: {
    title: 'Contact',
    updated: 'Support hours: Mon–Sat, 10:00 AM – 6:00 PM IST',
    sections: [
      {
        heading: 'Email',
        body: 'General support, refunds, and billing inquiries:\nsupport@jobsforgeeks.in',
      },
      {
        heading: 'Website',
        body: 'https://jobsforgeeks.in',
      },
      {
        heading: 'Operating entity',
        body: 'JobsForGeeks (Independent SaaS Product)\nIndia — Operated by Rudra Tiwari',
      },
      {
        heading: 'Response time',
        body: 'We typically respond to all support and billing emails within 24–48 business hours.',
      },
    ],
  },
};

export function LegalModal({ doc, onClose }: LegalModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (doc) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [doc]);

  useEffect(() => {
    return enableDialogLightDismissFallback(dialogRef.current);
  }, []);

  const entry = doc ? LEGAL_COPY[doc] : null;

  return (
    <dialog
      ref={dialogRef}
      id="legal-dialog"
      aria-labelledby="legal-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {entry && (
        <>
          <div className="dialog-header">
            <div>
              <h1 id="legal-dialog-title" className="dialog-title">
                {entry.title}
              </h1>
              <p className="dialog-subtitle">
                {entry.updated}
              </p>
            </div>
            <button
              type="button"
              className="dialog-close"
              aria-label={`Close ${entry.title}`}
              onClick={() => dialogRef.current?.close()}
            >
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="dialog-body">
            {entry.sections.map((sec) => (
              <div key={sec.heading} className="detail-block">
                <h2>{sec.heading}</h2>
                <p>{sec.body}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}
