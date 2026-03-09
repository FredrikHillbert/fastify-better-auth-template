/**
 * Email utility — swap the implementation for your provider of choice.
 *
 * Popular options:
 *   • Resend     → https://resend.com  (npm install resend)
 *   • Nodemailer → https://nodemailer.com
 *   • SendGrid   → https://sendgrid.com
 *
 * In development (NODE_ENV !== "production") emails are logged to the console
 * so you can iterate without a real provider.
 */

const isDev = process.env.NODE_ENV !== "production";

export async function sendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<void> {
  if (isDev) {
    console.log("\n📧 [DEV] Email not sent — logged instead:");
    console.log(`  To:      ${to}`);
    console.log(`  Subject: ${subject}`);
    console.log(`  Body:    ${html.replace(/<[^>]+>/g, "").slice(0, 200)}…\n`);
    return;
  }

  // ── Production: replace this block with your provider ──────────────────────
  //
  // Example with Resend:
  //
  //   import { Resend } from "resend";
  //   const resend = new Resend(process.env.RESEND_API_KEY);
  //   await resend.emails.send({
  //     from: "Your App <noreply@yourdomain.com>",
  //     to: [to],
  //     subject,
  //     html,
  //   });
  //
  // ───────────────────────────────────────────────────────────────────────────

  throw new Error(
    "sendEmail: no production email provider configured. " +
      "See src/lib/email.ts for setup instructions.",
  );
}
