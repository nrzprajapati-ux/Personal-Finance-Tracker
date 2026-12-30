#!/usr/bin/env node
/**
 * Checks the email settings, and optionally sends one real test email.
 *
 *   npm run email:check                      # checks key, IP access and sender only
 *   npm run email:check -- you@gmail.com     # also sends a test welcome email
 */
import { checkEmailService, sendWelcomeEmail } from '../services/email.service.js';

const to = process.argv[2];
try {
  const verified = await checkEmailService();
  console.log(verified
    ? 'Email service ready: key accepted and sender verified.'
    : 'Key accepted. It is a send-only key, so MAIL_FROM could not be checked: send a test email to confirm it.');
  if (to) console.log(`Accepted by Brevo for delivery, message id ${await sendWelcomeEmail(to)}. Check the inbox and the spam folder.`);
} catch (err) {
  console.error(`Email is not working: ${err.message}`);
  process.exitCode = 1;
}
