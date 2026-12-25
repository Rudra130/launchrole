// Supabase Edge Function: razorpay-verify
// Verifies Razorpay HMAC-SHA256 signature server-side and upgrades the user to Pro
// Deploy with: supabase functions deploy razorpay-verify
// Secrets:     supabase secrets set RAZORPAY_KEY_SECRET=your_secret

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      purpose, // 'pro_monthly' | 'pro_yearly' | 'featured_job'
      submission_id,
    } = await req.json();

    const secret = Deno.env.get("RAZORPAY_KEY_SECRET");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!secret || !supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: "Server secrets not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 1. Authenticate caller from Authorization JWT when present
    const authHeader = req.headers.get("Authorization") ?? "";
    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const jwt = authHeader.replace("Bearer ", "").trim();
    let userId: string | null = null;
    if (jwt) {
      const { data: userData } = await adminClient.auth.getUser(jwt);
      userId = userData?.user?.id ?? null;
    }

    if ((purpose === "pro_monthly" || purpose === "pro_yearly") && !userId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Verify Razorpay signature
    const expected = await hmacSha256Hex(secret, `${razorpay_order_id}|${razorpay_payment_id}`);
    if (expected !== razorpay_signature) {
      return new Response(JSON.stringify({ error: "Invalid payment signature" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Validate existing payment_orders row to prevent purpose/user spoofing
    const { data: orderRow, error: orderFetchErr } = await adminClient
      .from("payment_orders")
      .select("user_id, purpose, amount_paise")
      .eq("razorpay_order_id", razorpay_order_id)
      .maybeSingle();

    if (orderFetchErr || !orderRow) {
      return new Response(JSON.stringify({ error: "Payment order not found" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (orderRow.purpose !== purpose) {
      return new Response(JSON.stringify({ error: "Payment purpose mismatch" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if ((purpose === "pro_monthly" || purpose === "pro_yearly") && orderRow.user_id !== userId) {
      return new Response(JSON.stringify({ error: "Payment order user mismatch" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Mark verified payment order paid
    const amountPaise = orderRow.amount_paise ?? (purpose === "pro_yearly" ? 149900 : purpose === "featured_job" ? 99900 : 14900);
    await adminClient
      .from("payment_orders")
      .update({
        razorpay_payment_id,
        amount_paise: amountPaise,
        status: "paid",
      })
      .eq("razorpay_order_id", razorpay_order_id);

    // 5. Upgrade profile if Pro subscription, or mark featured job submission paid
    if ((purpose === "pro_monthly" || purpose === "pro_yearly") && userId) {
      const days = purpose === "pro_yearly" ? 365 : 30;
      const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      await adminClient
        .from("profiles")
        .update({ plan: "pro", pro_expires_at: expiresAt, updated_at: new Date().toISOString() })
        .eq("id", userId);
    } else if (purpose === "featured_job" && submission_id) {
      await adminClient
        .from("employer_submissions")
        .update({ payment_status: "paid" })
        .eq("id", submission_id);
    }

    return new Response(
      JSON.stringify({ verified: true, purpose }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
