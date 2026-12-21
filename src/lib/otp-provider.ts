/**
 * Delivers login codes. Set OTP_PROVIDER to choose:
 *
 *   console (default) - prints the code in the server log. In development the code
 *                       is also returned to the login screen so testing needs no phone.
 *                       Refused in production.
 *   screen            - DEMO ONLY. Shows the code on the login screen, also in production.
 *                       Anyone who opens the site can log in as any number, so limit it with
 *                       OTP_SCREEN_ALLOWLIST="9845012345,9000000000" (comma-separated mobiles).
 *                       Replace with a real provider before real customers use the app.
 *   msg91             - not wired yet. Add the MSG91 (SMS needs DLT template approval)
 *                       or WhatsApp OTP call here when an account is ready.
 */
export function otpProvider(): string {
  return process.env.OTP_PROVIDER || "console";
}

/** Numbers allowed to log in while codes are shown on screen. Empty list = every number. */
export function screenAllowlist(): string[] {
  return (process.env.OTP_SCREEN_ALLOWLIST || "")
    .split(",")
    .map((entry) => entry.replace(/\D/g, "").slice(-10))
    .filter(Boolean);
}

/** True when this number may ask for a code with the current provider. */
export function otpAllowedFor(mobile: string): boolean {
  if (otpProvider() !== "screen") return true;
  const list = screenAllowlist();
  return list.length === 0 || list.includes(mobile);
}

let warned = false;

export async function sendOtp(mobile: string, code: string): Promise<{ devCode?: string }> {
  const provider = otpProvider();

  if (provider === "console") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Login codes cannot be sent: set OTP_PROVIDER to a real SMS/WhatsApp provider (or 'screen' for a demo)");
    }
    console.info(`[hisaab] OTP for ${mobile}: ${code}`);
    return { devCode: code };
  }

  if (provider === "screen") {
    if (!warned) {
      warned = true;
      console.warn(
        `[hisaab] OTP_PROVIDER=screen: login codes are shown on screen (demo mode). ` +
          (screenAllowlist().length ? `Allowed numbers: ${screenAllowlist().length}.` : "Any number can log in. Set OTP_SCREEN_ALLOWLIST."),
      );
    }
    return { devCode: code };
  }

  throw new Error(`OTP provider "${provider}" is not set up yet`);
}
