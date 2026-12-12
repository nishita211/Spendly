import {
  Utensils,
  ShoppingBag,
  Car,
  Film,
  GraduationCap,
  HeartPulse,
  FileText,
  Briefcase,
  Laptop,
  Building2,
  CircleDollarSign,
} from "lucide-react";

export const STORAGE_KEY = "spendly_transactions_v1";

export const EXPENSE_CATEGORIES = [
  "Food",
  "Shopping",
  "Transport",
  "Entertainment",
  "Education",
  "Healthcare",
  "Bills",
  "Other",
];

export const INCOME_CATEGORIES = [
  "Salary",
  "Freelance",
  "Business",
  "Other",
];

export const ALL_CATEGORIES = [
  "Food",
  "Shopping",
  "Transport",
  "Entertainment",
  "Education",
  "Healthcare",
  "Bills",
  "Salary",
  "Freelance",
  "Business",
  "Other",
];

export const PAYMENT_METHODS = [
  "UPI",
  "Cash",
  "Debit Card",
  "Credit Card",
  "Bank Transfer",
  "Other",
];

export const CATEGORY_ICONS = {
  Food: Utensils,
  Shopping: ShoppingBag,
  Transport: Car,
  Entertainment: Film,
  Education: GraduationCap,
  Healthcare: HeartPulse,
  Bills: FileText,
  Salary: Briefcase,
  Freelance: Laptop,
  Business: Building2,
  Other: CircleDollarSign,
};

export function getCategoryIcon(category) {
  return CATEGORY_ICONS[category] || CircleDollarSign;
}

export function getTodayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getStarterTransactions() {
  return [
    {
      id: "starter-1",
      title: "Monthly Salary",
      amount: 12000,
      type: "income",
      category: "Salary",
      date: "2026-12-01",
      paymentMethod: "Bank Transfer",
      description: "December monthly stipend / salary",
    },
    {
      id: "starter-2",
      title: "Zomato",
      amount: 450,
      type: "expense",
      category: "Food",
      date: "2026-12-12",
      paymentMethod: "UPI",
      description: "Lunch order",
    },
    {
      id: "starter-3",
      title: "Uber",
      amount: 250,
      type: "expense",
      category: "Transport",
      date: "2026-12-11",
      paymentMethod: "UPI",
      description: "Commute ride",
    },
    {
      id: "starter-4",
      title: "Amazon",
      amount: 1200,
      type: "expense",
      category: "Shopping",
      date: "2026-12-10",
      paymentMethod: "Debit Card",
      description: "Desk accessories",
    },
    {
      id: "starter-5",
      title: "Netflix",
      amount: 199,
      type: "expense",
      category: "Entertainment",
      date: "2026-12-09",
      paymentMethod: "Credit Card",
      description: "Monthly streaming plan",
    },
    {
      id: "starter-6",
      title: "Cafe Coffee Day",
      amount: 300,
      type: "expense",
      category: "Food",
      date: "2026-12-08",
      paymentMethod: "UPI",
      description: "Coffee with friends",
    },
  ];
}
