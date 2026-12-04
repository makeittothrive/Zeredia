export const DEFAULT_META = {
  roomTypes: [],
  roomTerms: [],
  roomStatuses: [],
  tenantStatuses: [],
  paymentStatuses: [],
  paymentMethods: [],
  receivableTypes: [],
  propertyGroups: [],
  propertyTypes: [],
  expenseCategories: [],
  customIncomeCategories: [],
  idTypes: [],
  documentTypes: [],
  userRoles: [],
  timeframeOptions: [
    { value: 7, label: "Next 7 Days" },
    { value: 15, label: "Next 15 Days" },
    { value: 30, label: "Next 30 Days" },
    { value: 60, label: "Next 60 Days" },
    { value: 90, label: "Next 90 Days" }
  ],
  discountMonths: [...Array(36)].map((_, i) => {
    const d = new Date(2026, i, 1); // starts January 2026 (36 months: 2026-2028)
    return {
      val: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en", { month: "long", year: "numeric" })
    };
  }),
  monthOptions: [...Array(12)].map((_, i) => {
    const d = new Date(new Date().getFullYear(), i, 1);
    return {
      val: `${d.getFullYear()}-${String(i + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en", { month: "short", year: "numeric" })
    };
  }),
  defaults: {}
};
