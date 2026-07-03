import "server-only";
import { Resend } from "resend";

// If RESEND_API_KEY is missing, email notifications are silently skipped
// rather than crashing the workflow action that triggered them.
export const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

export const FROM_ADDRESS =
  process.env.EMAIL_FROM ?? "Audit Service <onboarding@resend.dev>";

export const APP_URL =
  process.env.APP_URL ?? "http://localhost:3000";
