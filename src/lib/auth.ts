import "dotenv/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { expo } from "@better-auth/expo";
import { bearer } from "better-auth/plugins";
import { prisma } from "./prisma";
import { sendEmail } from "./email";
import os from "os";

const isDev = process.env.NODE_ENV !== "production";

// ── Base URL resolution ────────────────────────────────────────────────────────
// Better Auth needs to know its own URL so it can build callback links.
//
// Priority:
//  1. BETTER_AUTH_URL env var  →  use as-is (ensure it ends with /api/auth)
//  2. Development              →  auto-detect local IP so Expo on a physical
//                                 device can reach your laptop's server
//  3. Production               →  set BETTER_AUTH_URL in your deployment env

function getLocalIp(): string {
  const interfaces = os.networkInterfaces();
  for (const iface of Object.values(interfaces).flat()) {
    if (iface?.family === "IPv4" && !iface.internal) return iface.address;
  }
  return "localhost";
}

function resolveBaseURL(): string {
  const envUrl = process.env.BETTER_AUTH_URL;
  if (envUrl) {
    return envUrl.endsWith("/api/auth")
      ? envUrl
      : `${envUrl.replace(/\/$/, "")}/api/auth`;
  }
  return isDev
    ? `http://${getLocalIp()}:3001/api/auth`
    : (() => {
        throw new Error(
          "BETTER_AUTH_URL is required in production. Set it to your API's public URL.",
        );
      })();
}

export const baseURL = resolveBaseURL();

// ── Auth instance ──────────────────────────────────────────────────────────────
export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  baseURL,

  // bearer()  – lets native / mobile clients authenticate with a Bearer token
  //             in the Authorization header (instead of a cookie).
  // expo()    – adds Expo-specific session handling so React Native apps work
  //             out of the box. Remove if you're not building for Expo.
  plugins: [bearer(), expo()],

  // ── Trusted origins ──────────────────────────────────────────────────────
  // In development we allow all Expo client origins so physical devices and
  // simulators can connect without hardcoding IPs.
  // In production, list only your real client domains.
  trustedOrigins: isDev
    ? [
        "exp://*/*", // any Expo dev client
        "http://localhost:*", // browser dev
        "http://192.168.*.*:*", // LAN
        "http://10.0.*.*:*",
        "myapp://", // your app's custom deep-link scheme
      ]
    : [
        process.env.CLIENT_ORIGIN ?? "", // e.g. https://myapp.com
        "myapp://",
      ],

  // ── Session ───────────────────────────────────────────────────────────────
  session: {
    // Disable cookie caching to prevent oversized cookie headers (HTTP 431).
    cookieCache: { enabled: false },
  },

  // ── Email + password ──────────────────────────────────────────────────────
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    requireEmailVerification: true,

    sendResetPassword: async ({ user, url }) => {
      await sendEmail(
        user.email,
        "Reset your password",
        `<p>Click <a href="${url}">here</a> to reset your password.</p>
         <p>This link expires in 1 hour.</p>`,
      );
    },
  },

  // ── Email verification ────────────────────────────────────────────────────
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 24 * 60 * 60, // 24 hours

    // After email verification, redirect the user back to your app.
    // For web: redirect to a success page.
    // For native: redirect to a deep link (e.g. myapp://verified).
    callbackURL: isDev
      ? `http://${getLocalIp()}:3001/verified`
      : (process.env.EMAIL_VERIFY_CALLBACK_URL ?? "myapp://verified"),

    sendVerificationEmail: async ({ user, token }) => {
      const callbackBase = isDev
        ? `http://${getLocalIp()}:3001/verified`
        : (process.env.EMAIL_VERIFY_CALLBACK_URL ?? "myapp://verified");

      const verifyLink = `${callbackBase}?token=${encodeURIComponent(token)}`;

      await sendEmail(
        user.email,
        "Verify your email",
        `<p>Hi ${user.name},</p>
         <p>Click <a href="${verifyLink}">here</a> to verify your email.</p>
         <p>This link expires in 24 hours.</p>`,
      );
    },
  },

  // ── Social providers (optional) ───────────────────────────────────────────
  // Uncomment and add credentials to your .env to enable.
  //
  // socialProviders: {
  //   google: {
  //     clientId:     process.env.GOOGLE_CLIENT_ID!,
  //     clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
  //     redirectURI:  `${baseURL}/callback/google`,
  //   },
  //   apple: {
  //     clientId:     process.env.APPLE_CLIENT_ID!,
  //     clientSecret: process.env.APPLE_CLIENT_SECRET!,
  //     redirectURI:  `${baseURL}/callback/apple`,
  //   },
  // },

  // ── Rate limiting ─────────────────────────────────────────────────────────
  rateLimit: {
    enabled: true,
    window: 60, // seconds
    max: 20, // requests per window per IP
  },
});
