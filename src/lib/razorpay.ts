import { isSupabaseConfigured, supabase } from './supabase';

export type RazorpayPurpose = 'pro_monthly' | 'pro_yearly' | 'featured_job';

export interface RazorpayCheckoutOptions {
  purpose: RazorpayPurpose;
  description: string;
  prefillEmail?: string;
  prefillName?: string;
  submissionId?: string;
  onSuccess: () => void;
  onError: (msg: string) => void;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

export const razorpayKeyId = (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined)?.trim() || '';

export const isRazorpayLiveReady = Boolean(
  isSupabaseConfigured &&
    supabase &&
    razorpayKeyId &&
    !razorpayKeyId.includes('xxxx'),
);

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-razorpay="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpay = 'true';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function startRazorpayCheckout(opts: RazorpayCheckoutOptions): Promise<void> {
  if (!isRazorpayLiveReady || !supabase) {
    opts.onError('Razorpay keys or Supabase connection are not configured yet.');
    return;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    opts.onError('Could not load Razorpay Checkout. Check your internet connection.');
    return;
  }

  // 1. Create order server-side via Supabase Edge Function
  const { data: order, error: orderErr } = await supabase.functions.invoke('razorpay-create-order', {
    body: {
      purpose: opts.purpose,
      submission_id: opts.submissionId,
    },
  });

  if (orderErr || !order?.order_id) {
    opts.onError(orderErr?.message || order?.error || 'Could not create payment order.');
    return;
  }

  // 2. Open Razorpay hosted popup
  const rzp = new window.Razorpay({
    key: order.key_id || razorpayKeyId,
    amount: order.amount,
    currency: order.currency || 'INR',
    name: 'JobsForGeeks',
    description: opts.description,
    order_id: order.order_id,
    prefill: {
      name: opts.prefillName || '',
      email: opts.prefillEmail || '',
    },
    theme: {
      color: '#0D1E21',
    },
    handler: async (response: RazorpaySuccessResponse) => {
      // 3. Verify HMAC-SHA256 signature server-side before unlocking Pro
      const { data: verifyData, error: verifyErr } = await supabase!.functions.invoke('razorpay-verify', {
        body: {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
          purpose: opts.purpose,
          submission_id: opts.submissionId,
        },
      });

      if (verifyErr || !verifyData?.verified) {
        opts.onError(verifyErr?.message || verifyData?.error || 'Payment verification failed.');
        return;
      }

      opts.onSuccess();
    },
  });

  rzp.on('payment.failed', (resp) => {
    opts.onError(resp?.error?.description || 'Payment failed or was cancelled.');
  });

  rzp.open();
}
