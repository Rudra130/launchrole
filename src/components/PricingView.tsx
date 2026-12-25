import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, X } from 'lucide-react';
import { isRazorpayLiveReady, startRazorpayCheckout } from '../lib/razorpay';
import type { UserPlan, UserProfile } from '../types';
import { enableDialogLightDismissFallback } from '../utils/format';

interface PricingViewProps {
  plan: UserPlan;
  user: UserProfile | null;
  onSetPlan: (next: UserPlan) => void;
  onOpenAuth: () => void;
  onGoPostJob: () => void;
  onNotify: (msg: string) => void;
}

export function PricingView({
  plan,
  user,
  onSetPlan,
  onOpenAuth,
  onGoPostJob,
  onNotify,
}: PricingViewProps) {
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');
  const checkoutDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = checkoutDialogRef.current;
    if (!dialog) return;
    if (checkoutOpen && !dialog.open) dialog.showModal();
    if (!checkoutOpen && dialog.open) dialog.close();
  }, [checkoutOpen]);

  useEffect(() => {
    return enableDialogLightDismissFallback(checkoutDialogRef.current);
  }, []);

  const proPrice = billing === 'monthly' ? 149 : 1499;
  const purpose = billing === 'monthly' ? 'pro_monthly' : 'pro_yearly';

  const handlePayPro = async () => {
    setPayError('');
    if (isRazorpayLiveReady) {
      if (!user || user.isDemoUser) {
        checkoutDialogRef.current?.close();
        onOpenAuth();
        onNotify('Sign in first to link Pro to your account.');
        return;
      }
      setPaying(true);
      await startRazorpayCheckout({
        purpose,
        description: `JobsForGeeks Pro (${billing === 'monthly' ? 'Monthly' : 'Yearly'})`,
        prefillEmail: user.email,
        prefillName: user.fullName,
        onSuccess: () => {
          setPaying(false);
          onSetPlan('pro');
          checkoutDialogRef.current?.close();
          onNotify('Payment verified! Pro is now active.');
        },
        onError: (msg) => {
          setPaying(false);
          setPayError(msg);
        },
      });
    } else {
      setCheckoutOpen(true);
    }
  };

  return (
    <section className="container page-section">
      <div className="page-header">
        <div>
          <h1>Pricing</h1>
          <p>Simple plans for candidates at every level and teams hiring tech talent.</p>
        </div>
      </div>

      <div className="billing-switch" role="group" aria-label="Billing interval">
        <button
          type="button"
          className="billing-btn"
          aria-pressed={billing === 'monthly'}
          onClick={() => setBilling('monthly')}
        >
          Monthly
        </button>
        <button
          type="button"
          className="billing-btn"
          aria-pressed={billing === 'yearly'}
          onClick={() => setBilling('yearly')}
        >
          Yearly (−16%)
        </button>
      </div>

      <div className="pricing-grid">
        <article className="price-col">
          <div className="price-name">Free</div>
          <div className="price-figure">
            <span className="price-num">₹0</span>
            <span className="price-per">/ forever</span>
          </div>
          <p className="price-summary">Preview the latest openings before unlocking.</p>
          <ul className="plain-list">
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Top 5 latest openings free</li>
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Direct application links</li>
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Up to 5 saved roles</li>
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> 1 job alert rule</li>
          </ul>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={plan === 'free'}
            onClick={() => onSetPlan('free')}
          >
            {plan === 'free' ? 'Current plan' : 'Switch to Free'}
          </button>
        </article>

        <article className="price-col price-col-pro">
          <div className="price-head-row">
            <div className="price-name">Pro</div>
            <span className="plan-pill">Popular</span>
          </div>
          <div className="price-figure">
            <span className="price-num">₹{proPrice.toLocaleString('en-IN')}</span>
            <span className="price-per">/ {billing === 'monthly' ? 'month' : 'year'}</span>
          </div>
          <p className="price-summary">For active job seekers applying daily.</p>
          <ul className="plain-list">
            <li><Check size={15} strokeWidth={2.2} aria-hidden="true" /> Unlock all live openings</li>
            <li><Check size={15} strokeWidth={2.2} aria-hidden="true" /> Unlimited saved roles &amp; notes</li>
            <li><Check size={15} strokeWidth={2.2} aria-hidden="true" /> Unlimited instant alerts</li>
            <li><Check size={15} strokeWidth={2.2} aria-hidden="true" /> CSV export of filtered results</li>
          </ul>
          <button
            type="button"
            className="btn btn-primary"
            disabled={paying || (plan === 'pro' && isRazorpayLiveReady)}
            onClick={handlePayPro}
          >
            {paying
              ? 'Opening Razorpay...'
              : plan === 'pro'
                ? 'Pro active'
                : `Pay ₹${proPrice.toLocaleString('en-IN')} via Razorpay`}
          </button>
        </article>

        <article className="price-col">
          <div className="price-name">Employer post</div>
          <div className="price-figure">
            <span className="price-num">₹999</span>
            <span className="price-per">/ 30 days</span>
          </div>
          <p className="price-summary">Pin any role across fresher to manager levels at the top of the board.</p>
          <ul className="plain-list">
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Pinned above regular listings</li>
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Featured label in search results</li>
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Included in candidate alerts</li>
            <li><Check size={14} strokeWidth={2} aria-hidden="true" /> Direct link to your ATS form</li>
          </ul>
          <button type="button" className="btn btn-secondary" onClick={onGoPostJob}>
            Post a job
          </button>
        </article>
      </div>

      {payError && (
        <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.86rem', marginBlockStart: '1rem' }}>
          {payError}
        </p>
      )}

      <div className="quiet-note-row">
        <span>
          {isRazorpayLiveReady
            ? 'Payments processed securely via Razorpay (UPI, cards, netbanking).'
            : `Previewing as ${plan === 'pro' ? 'Pro' : 'Free'} · Add VITE_RAZORPAY_KEY_ID & Supabase keys to take live payments.`}
        </span>
        {!isRazorpayLiveReady && (
          <button
            type="button"
            className="text-link-btn"
            onClick={() => onSetPlan(plan === 'pro' ? 'free' : 'pro')}
          >
            {plan === 'pro' ? 'Switch preview to Free' : 'Preview Pro features'}
          </button>
        )}
      </div>

      <div className="cta-band">
        <div>
          <h2>Hiring tech talent across any experience level?</h2>
          <p>Reach freshers, early-career builders, senior engineers, and managers directly on jobsforgeeks.in.</p>
        </div>
        <button type="button" className="btn btn-on-dark btn-lg" onClick={onGoPostJob}>
          Post a role
          <ChevronRight size={16} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>

      <dialog
        ref={checkoutDialogRef}
        id="checkout-dialog"
        className="dialog-narrow"
        aria-labelledby="checkout-title"
        onClose={() => {
          if (checkoutDialogRef.current) checkoutDialogRef.current.returnValue = '';
          setCheckoutOpen(false);
        }}
        {...({ closedby: 'any' } as Record<string, string>)}
      >
        <div className="dialog-header">
          <div>
            <h1 id="checkout-title" className="dialog-title">
              Razorpay Checkout (Test Setup)
            </h1>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginBlockStart: '0.15rem' }}>
              ₹{proPrice.toLocaleString('en-IN')} / {billing === 'monthly' ? 'month' : 'year'}
            </p>
          </div>
          <button
            type="button"
            className="dialog-close"
            aria-label="Close checkout"
            onClick={() => checkoutDialogRef.current?.close()}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="dialog-body">
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
            Razorpay checkout is wired via <code>razorpay-create-order</code> and <code>razorpay-verify</code> Supabase Edge Functions. Add your <code>VITE_RAZORPAY_KEY_ID</code> and Supabase keys to go live.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            style={{ width: '100%' }}
            onClick={() => {
              onSetPlan('pro');
              checkoutDialogRef.current?.close();
            }}
          >
            Simulate paid upgrade (Preview)
          </button>
        </div>
      </dialog>
    </section>
  );
}
