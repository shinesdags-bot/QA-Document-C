/* Finance permission table — the app's copy of public._fin_can (sql/01_finance.sql). The server is the authority;
   test/e2e.mjs compares this table with fin_access_matrix() and must find 0 mismatches. */
(function (root) {
  const CAN = {
    view: ["admin", "ceo", "accountant", "sales"],
    view_money: ["admin", "ceo", "accountant"],
    invoice: ["admin", "accountant", "sales"],
    receive: ["admin", "accountant", "sales"],
    customers: ["admin", "accountant", "sales"],
    cancel_invoice: ["admin", "accountant"],
    credit_note: ["admin", "accountant"],
    approve_credit: ["admin", "ceo"],
    bills: ["admin", "accountant"],
    pay_bills: ["admin", "accountant"],
    claim: ["admin", "ceo", "accountant", "sales"],
    approve_expense: ["admin", "ceo", "accountant"],
    reimburse: ["admin", "accountant"],
    money: ["admin", "accountant"],
    reconcile: ["admin", "accountant"],
    accountant_view: ["admin", "ceo", "accountant"],
    manual_journal: ["accountant"],
    approve_journal: ["admin", "ceo"],
    reports: ["admin", "ceo", "accountant"],
    roles: ["admin"],
    settings: ["admin"],
    approve_own: []
  };
  const ROLES = [
    { key: "admin", label: "Admin" }, { key: "ceo", label: "CEO" },
    { key: "accountant", label: "Accountant" }, { key: "sales", label: "Sales / Invoicing" }
  ];
  const can = (action, roles) => (CAN[action] || []).some((r) => (roles || []).includes(r));
  const api = { CAN, ROLES, can };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FIN_ROLES = api;
})(typeof window !== "undefined" ? window : globalThis);
