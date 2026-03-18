export interface Business {
  id: string;
  name: string;
  ownerEmail: string;
  createdAt: string;
}

export interface Account {
  id: string;
  businessId: string;
  name: 'Cash' | 'Bank' | 'UPI';
  balance: number;
  updatedAt: string;
}

export interface Sale {
  id: string;
  businessId: string;
  amount: number;
  paymentMode: 'Cash' | 'Bank' | 'UPI';
  date: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  businessId: string;
  amount: number;
  category: 'Rent' | 'Salary' | 'Transport' | 'Misc' | 'Auto';
  date: string;
  createdAt: string;
}

export interface Inventory {
  id: string;
  businessId: string;
  productName?: string;
  amount: number;
  quantity?: number;
  date: string;
  createdAt: string;
}

export interface Settings {
  id: string;
  businessId: string;
  monthlyBudget: number;
  autoExpenseEnabled: boolean;
  autoExpenseAmount: number;
}
