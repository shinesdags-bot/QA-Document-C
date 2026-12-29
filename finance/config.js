/* Public connection settings (the publishable key is safe to publish; data is protected by the database's own rules).
   Same Supabase project and accounts as QA Document Control, Inventory, Manufacturing and Purchases. */
window.FIN_CONFIG = {
  url: "https://lqtuwtfwyrhhvkebkgax.supabase.co",
  anonKey: "sb_publishable_HqIM1cQJAK7mg8hc7-Pypg_4BgyukIL",
  // Shares the QA app's session key on purpose: one sign-in for every Meats R Us app on this site.
  storageKey: "mru-qa-auth",
  version: "1.0.0"
};
