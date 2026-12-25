// Supabase Edge Function: razorpay-create-order
// Creates a Razorpay Order server-side using RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET
// Deploy with: supabase functions deploy razorpay-create-order
// Secrets:     supabase secrets set RAZORPAY_KEY_ID=rzp_live_xxx RAZORPAY_KEY_SECRET=xxx

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PRICE_MAP: Record<string, number> = {
  pro_monthly: 14900,  // ₹149 in paise (full access)
  pro_yearly: 149900,  // ₹1,499 in paise
  featured_job: 99900, // ₹999 in paise
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { purpose, submission_id } = await req.json();
    const amount = PRICE_MAP[purpose];
    if (!amount) {
      return new Response(JSON.stringify({ error: "Invalid payment purpose" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const keyId = Deno.env.get("RAZORPAY_KEY_ID");
    const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!keyId || !keySecret || !supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ error: "Razorpay secrets not configured on server" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Pro subscriptions require a logged-in user so we know which profile to upgrade
    let userId: string | null = null;
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace("Bearer ", "").trim();
    if (jwt) {
      const { data } = await adminClient.auth.getUser(jwt);
      userId = data?.user?.id ?? null;
    }

    if ((purpose === "pro_monthly" || purpose === "pro_yearly") && !userId) {
      return new Response(JSON.stringify({ error: "Sign in required for Pro subscription" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create order on Razorpay Orders API
    const auth = btoa(`${keyId}:${keySecret}`);
    const receipt = `lr_${Date.now()}`;
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount,
        currency: "INR",
        receipt,
        notes: { purpose, user_id: userId ?? "", submission_id: submission_id ?? "" },
      }),
    });

    const order = await rzpRes.json();
    if (!rzpRes.ok) {
      return new Response(JSON.stringify({ error: order?.error?.description || "Razorpay order failed" }), {
        status: rzpRes.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Log pending order in Postgres
    await adminClient.from("payment_orders").insert({
      user_id: userId,
      razorpay_order_id: order.id,
      purpose,
      amount_paise: amount,
      currency: "INR",
      status: "created",
      metadata: submission_id ? { submission_id } : {},
    });

    return new Response(
      JSON.stringify({
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        key_id: keyId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
