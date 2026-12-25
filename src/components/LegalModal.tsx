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
        heading: 'Service description',
        body: 'JobsForGeeks (jobsforgeeks.in) aggregates and curates public tech and AI job openings across all experience levels — from fresher and entry level to senior and manager roles — alongside optional paid tracking tools and employer job postings.',
      },
      {
        heading: 'External applications',
        body: 'Apply links direct you to third-party company career pages or job portals. JobsForGeeks does not guarantee hiring outcomes or represent external employers.',
      },
      {
        heading: 'Pro subscriptions & employer posts',
        body: 'Pro Candidate access is billed at ₹199/month or ₹1,499/year. Featured employer posts are billed one-time at ₹999 for 30 days of pinned visibility subject to review for quality and authenticity.',
      },
      {
        heading: 'Acceptable use',
        body: 'You agree not to scrape, resell, or redistribute jobsforgeeks.in listings in bulk, or submit fraudulent or misleading job postings.',
      },
    ],
  },
  refunds: {
    title: 'Refund & Cancellation Policy',
    updated: 'Effective December 25, 2026',
    sections: [
      {
        heading: 'Subscription cancellation',
        body: 'You may cancel a Pro subscription at any time before the next renewal date by emailing support@jobsforgeeks.in. Access remains active through the end of the paid period.',
      },
      {
        heading: 'Refund eligibility',
        body: 'If you experience a duplicate charge, technical failure preventing Pro activation, or accidentally purchased within 48 hours without exporting data, we issue a full refund within 5–7 business days to the original payment method via Razorpay.',
      },
      {
        heading: 'Employer featured posts',
        body: 'If a submitted featured job post is declined during review, 100% of the payment is refunded within 5–7 business days. Approved live listings are non-refundable once published.',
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
