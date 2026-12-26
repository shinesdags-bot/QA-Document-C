/* Public connection settings (the publishable key is safe to publish; data is protected by Row Level Security).
   Same Supabase project and accounts as QA Document Control and Inventory. */
window.MFG_CONFIG = {
  url: "https://lqtuwtfwyrhhvkebkgax.supabase.co",
  anonKey: "sb_publishable_HqIM1cQJAK7mg8hc7-Pypg_4BgyukIL",
  qaUrl: "../",
  invUrl: "../inventory/",
  // Shares the QA app's session key on purpose: signing in to one app signs you in to the others (same account).
  storageKey: "mru-qa-auth"
};
