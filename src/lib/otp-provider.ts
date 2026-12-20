/**
 * Delivers login codes. Set OTP_PROVIDER to choose:
 *
 *   console (default) - prints the code in the server log. In development the code
 *                       is also returned to the login screen so testing needs no phone.
 *   msg91             - not wired yet. Add the MSG91 (SMS needs DLT template approval)
 *                       or WhatsApp OTP call here when an account is ready.
 *
 * Production refuses the console provider so codes are never shown on screen.
 */
export async function sendOtp(mobile: string, code: string): Promise<{ devCode?: string }> {
  const provider = process.env.OTP_PROVIDER || "console";

  if (provider === "console") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Login codes cannot be sent: set OTP_PROVIDER to a real SMS/WhatsApp provider");
    }
    console.info(`[hisaab] OTP for ${mobile}: ${code}`);
    return { devCode: code };
  }

  throw new Error(`OTP provider "${provider}" is not set up yet`);
}
