export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  supporterUrl: process.env.EXPO_PUBLIC_SUPPORTER_URL ?? '',
  /** Where this app is served (for "your own link"). On the web, the page's own address is used when empty. */
  appUrl: process.env.EXPO_PUBLIC_APP_URL ?? '',
  /** The website's feedback page. Empty: next to the sender page (../feedback/). */
  feedbackUrl: process.env.EXPO_PUBLIC_FEEDBACK_URL ?? '',
  /** Public key for the morning nudge (web push). Empty turns the nudge off. */
  vapidPublicKey: process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '',
};

export const isConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey && config.supporterUrl);
