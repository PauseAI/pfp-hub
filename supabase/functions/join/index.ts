// The website's signup form posts here (via the Netlify proxy /api/join):
// name, email, zip, _gotcha (honeypot), optional src. Creates the auth user
// (the database trigger adds the profile) or updates the existing profile,
// then sends the welcome email if Resend is configured.
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const SUCCESS_URL = "https://peopleforapause.org/join#joined";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function readFields(req: Request): Promise<Record<string, string>> {
  const type = req.headers.get("content-type") ?? "";
  const raw: Record<string, unknown> = type.includes("application/json")
    ? await req.json()
    : Object.fromEntries(await req.formData());
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) fields[k] = String(v ?? "").trim();
  return fields;
}

function respond(req: Request, status: number, body: Record<string, unknown>): Response {
  const wantsHtml = (req.headers.get("accept") ?? "").includes("text/html");
  if (wantsHtml && status < 400) {
    return new Response(null, { status: 303, headers: { Location: SUCCESS_URL } });
  }
  return Response.json(body, { status });
}

// Sent only once the hub is live (Spec 5): HUB_LIVE gates it, so that setting
// RESEND_API_KEY for sign-in mails does not start welcome mails early.
async function sendWelcome(email: string, name: string): Promise<void> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || Deno.env.get("HUB_LIVE") !== "true") return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "People for a Pause <hello@pfpai.org>",
      to: [email],
      subject: "Welcome to People for a Pause",
      text: `Hi ${name || "there"},\n\nThanks for joining People for a Pause. We'll email you shortly with how to get started.\n\n— The PFP team`,
    }),
  });
  if (!res.ok) console.error("resend", res.status, await res.text());
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let f: Record<string, string>;
  try {
    f = await readFields(req);
  } catch {
    return Response.json({ ok: false, error: "bad request" }, { status: 400 });
  }

  // Honeypot filled in: a bot. Pretend it worked.
  if (f._gotcha) return respond(req, 200, { ok: true });

  const email = f.email?.toLowerCase() ?? "";
  const { name = "", zip = "", src: source = "" } = f;
  if (!EMAIL_RE.test(email)) return respond(req, 400, { ok: false, error: "invalid email" });
  if (!/^\d{5}$/.test(zip)) return respond(req, 400, { ok: false, error: "invalid zip" });

  const { error } = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name, zip, source },
  });
  if (error?.code === "email_exists") {
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ name, zip })
      .eq("email", email);
    if (updateError) {
      console.error("profile update", updateError);
      return respond(req, 500, { ok: false, error: "database" });
    }
  } else if (error) {
    console.error("create user", error);
    return respond(req, 500, { ok: false, error: "database" });
  }

  try {
    await sendWelcome(email, name);
  } catch (e) {
    console.error("resend", e);
  }
  return respond(req, 200, { ok: true });
});
