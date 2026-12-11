/**
 * Outbound email stub.
 *
 * The app has no email infrastructure yet (no SMTP / Resend / SES), so
 * transactional messages are written to the server console instead of being
 * delivered. When a real provider is introduced, implement the functions
 * here; call sites (e.g. /api/auth/forgot-password) stay unchanged.
 */

export type ResetEmailInput = {
  /** Recipient address. */
  to: string;
  /** Display name of the recipient. */
  name: string;
  /** The password-reset link to include in the message. */
  url: string;
};

/**
 * "Send" a password-reset email: in this stub it prints the message and the
 * reset link to the server console.
 */
export function sendResetEmail(input: ResetEmailInput): Promise<void> {
  console.info(
    `[email] (stub, no provider configured) password reset for ${input.name} <${input.to}>:\n` +
      `  ${input.url}`,
  );
  return Promise.resolve();
}
