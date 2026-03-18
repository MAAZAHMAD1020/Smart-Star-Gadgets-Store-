import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  History, 
  Wallet, 
  Settings as SettingsIcon, 
  Plus, 
  TrendingUp, 
  TrendingDown, 
  Package, 
  LogOut, 
  ChevronRight, 
  Building2,
  Trash2,
  Edit2,
  Download,
  Upload,
  RefreshCw,
  Search,
  Mail,
  Lock
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp,
  getDocs,
  writeBatch,
  getDoc,
  getDocFromServer
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  LineChart,
  Line
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { format, parseISO } from 'date-fns';
import { db, auth, signIn, signInManual, registerManual, logOut } from './firebase';
import { Business, Account, Sale, Expense, Inventory, Settings } from './types';
import { formatCurrency, formatDate, formatDateTime } from './utils';

// --- Error Handling ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = "Something went wrong.";
      try {
        if (this.state.error?.message) {
          const parsed = JSON.parse(this.state.error.message);
          if (parsed.error) errorMessage = `Firestore Error: ${parsed.error} (${parsed.operationType} on ${parsed.path})`;
        }
      } catch (e) {
        errorMessage = this.state.error?.message || errorMessage;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-red-50 p-4">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center space-y-4 border-2 border-red-200">
            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
              <TrendingDown className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">Application Error</h2>
            <p className="text-gray-600">{errorMessage}</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-[#004d40] text-[#fbc02d] rounded-xl font-bold hover:bg-[#003d33] transition-all"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

const Button = ({ 
  className, 
  variant = 'primary', 
  size = 'md', 
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { 
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}) => {
  const variants = {
    primary: 'bg-[#004d40] text-[#fbc02d] hover:bg-[#003d33]',
    secondary: 'bg-[#fbc02d] text-[#004d40] hover:bg-[#f9a825]',
    outline: 'border-2 border-[#004d40] text-[#004d40] hover:bg-[#004d40] hover:text-[#fbc02d]',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'hover:bg-gray-100 text-gray-600',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2',
    lg: 'px-6 py-3 text-lg',
    icon: 'p-2',
  };
  return (
    <button 
      className={cn(
        'rounded-xl font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
};

const Card = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn('bg-white rounded-2xl shadow-sm border border-gray-100 p-4', className)}>
    {children}
  </div>
);

const Input = ({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) => (
  <div className="space-y-1">
    {label && <label className="text-sm font-medium text-gray-700">{label}</label>}
    <input 
      className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-[#004d40] focus:border-transparent outline-none transition-all"
      {...props}
    />
  </div>
);

const Select = ({ label, options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; options: { label: string; value: string }[] }) => (
  <div className="space-y-1">
    {label && <label className="text-sm font-medium text-gray-700">{label}</label>}
    <select 
      className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-[#004d40] focus:border-transparent outline-none transition-all bg-white"
      {...props}
    >
      {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
    </select>
  </div>
);

// --- Main App ---

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'history' | 'accounts' | 'settings'>('dashboard');
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<Inventory[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [isAddingBusiness, setIsAddingBusiness] = useState(false);
  const [isAddingSale, setIsAddingSale] = useState(false);
  const [isAddingExpense, setIsAddingExpense] = useState(false);
  const [isAddingStock, setIsAddingStock] = useState(false);
  const [historySubTab, setHistorySubTab] = useState<'all' | 'sales' | 'expenses' | 'stock' | 'summary'>('all');
  const [historyDateFilter, setHistoryDateFilter] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [historyEndDateFilter, setHistoryEndDateFilter] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [isImporting, setIsImporting] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analyticsRange, setAnalyticsRange] = useState({
    start: format(new Date(new Date().setDate(new Date().getDate() - 30)), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });
  const [selectedDayHistory, setSelectedDayHistory] = useState<string | null>(null);
  const [isHistorySearchOpen, setIsHistorySearchOpen] = useState(false);
  const [selectedHistoryDay, setSelectedHistoryDay] = useState<string | null>(null);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
  }>({ isOpen: false, title: '', message: '' });

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });

    // Test connection to Firestore
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    return unsubscribe;
  }, []);

  // Fetch businesses
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'businesses'), where('ownerEmail', '==', user.email));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const biz = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Business));
      setBusinesses(biz);
      if (biz.length > 0 && !activeBusiness) {
        setActiveBusiness(biz[0]);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'businesses');
    });
    return unsubscribe;
  }, [user]);

  // Fetch business data
  useEffect(() => {
    if (!activeBusiness) return;

    const unsubAccounts = onSnapshot(query(collection(db, 'accounts'), where('businessId', '==', activeBusiness.id)), (s) => {
      setAccounts(s.docs.map(d => ({ id: d.id, ...d.data() } as Account)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'accounts');
    });

    const unsubSales = onSnapshot(query(collection(db, 'sales'), where('businessId', '==', activeBusiness.id)), (s) => {
      setSales(s.docs.map(d => ({ id: d.id, ...d.data() } as Sale)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'sales');
    });

    const unsubExpenses = onSnapshot(query(collection(db, 'expenses'), where('businessId', '==', activeBusiness.id)), (s) => {
      setExpenses(s.docs.map(d => ({ id: d.id, ...d.data() } as Expense)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'expenses');
    });

    const unsubInventory = onSnapshot(query(collection(db, 'inventory'), where('businessId', '==', activeBusiness.id)), (s) => {
      setInventory(s.docs.map(d => ({ id: d.id, ...d.data() } as Inventory)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'inventory');
    });

    const unsubSettings = onSnapshot(query(collection(db, 'settings'), where('businessId', '==', activeBusiness.id)), (s) => {
      if (!s.empty) {
        setSettings({ id: s.docs[0].id, ...s.docs[0].data() } as Settings);
      } else {
        setSettings(null);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings');
    });

    return () => {
      unsubAccounts();
      unsubSales();
      unsubExpenses();
      unsubInventory();
      unsubSettings();
    };
  }, [activeBusiness]);

  // Auto-expense logic
  useEffect(() => {
    if (!activeBusiness || !settings?.autoExpenseEnabled || !settings.autoExpenseAmount) return;

    const today = format(new Date(), 'yyyy-MM-dd');
    const hasTodayAutoExpense = expenses.some(e => e.category === 'Auto' && e.date === today);

    if (!hasTodayAutoExpense) {
      const dailyAmount = settings.autoExpenseAmount / 30; // Rough daily split
      const createAutoExpense = async () => {
        try {
          await addDoc(collection(db, 'expenses'), {
            businessId: activeBusiness.id,
            amount: Math.round(dailyAmount),
            category: 'Auto',
            date: today,
            createdAt: new Date().toISOString()
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'expenses');
        }
      };
      createAutoExpense();
    }
  }, [activeBusiness, settings, expenses]);

  // --- Handlers ---

  const handleAddBusiness = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    if (!name || !user) return;

    try {
      const docRef = await addDoc(collection(db, 'businesses'), {
        name,
        ownerEmail: user.email,
        createdAt: new Date().toISOString()
      });
      
      // Initialize accounts for new business
      const accountsRef = collection(db, 'accounts');
      const batch = writeBatch(db);
      ['Cash', 'Bank', 'UPI'].forEach(name => {
        const newDoc = doc(accountsRef);
        batch.set(newDoc, {
          businessId: docRef.id,
          name,
          balance: 0,
          updatedAt: new Date().toISOString()
        });
      });
      await batch.commit();

      // Initialize settings
      await addDoc(collection(db, 'settings'), {
        businessId: docRef.id,
        monthlyBudget: 0,
        autoExpenseEnabled: false,
        autoExpenseAmount: 0
      });

      // Switch to new business
      setActiveBusiness({ id: docRef.id, name, ownerEmail: user.email, createdAt: new Date().toISOString() });
      setIsAddingBusiness(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'businesses/initialization');
    }
  };

  const handleAddSale = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = Number(formData.get('amount'));
    const paymentMode = formData.get('paymentMode') as 'Cash' | 'Bank' | 'UPI';
    const date = formData.get('date') as string;

    if (!activeBusiness || !amount) return;

    try {
      await addDoc(collection(db, 'sales'), {
        businessId: activeBusiness.id,
        amount,
        paymentMode,
        date,
        createdAt: new Date().toISOString()
      });

      // Update account balance
      const account = accounts.find(a => a.name === paymentMode);
      if (account) {
        await updateDoc(doc(db, 'accounts', account.id), {
          balance: account.balance + amount,
          updatedAt: new Date().toISOString()
        });
      }

      setIsAddingSale(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sales/accounts');
    }
  };

  const handleAddExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = Number(formData.get('amount'));
    const category = formData.get('category') as any;
    const date = formData.get('date') as string;
    const paymentMode = formData.get('paymentMode') as 'Cash' | 'Bank' | 'UPI';

    if (!activeBusiness || !amount) return;

    try {
      await addDoc(collection(db, 'expenses'), {
        businessId: activeBusiness.id,
        amount,
        category,
        date,
        createdAt: new Date().toISOString()
      });

      // Update account balance
      const account = accounts.find(a => a.name === paymentMode);
      if (account) {
        await updateDoc(doc(db, 'accounts', account.id), {
          balance: account.balance - amount,
          updatedAt: new Date().toISOString()
        });
      }

      setIsAddingExpense(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'expenses/accounts');
    }
  };

  const handleAddStock = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const amount = Number(formData.get('amount'));
    const productName = formData.get('productName') as string;
    const quantity = Number(formData.get('quantity'));
    const date = formData.get('date') as string;
    const paymentMode = formData.get('paymentMode') as 'Cash' | 'Bank' | 'UPI';

    if (!activeBusiness || !amount) return;

    try {
      await addDoc(collection(db, 'inventory'), {
        businessId: activeBusiness.id,
        amount,
        productName,
        quantity,
        date,
        createdAt: new Date().toISOString()
      });

      // Update account balance
      const account = accounts.find(a => a.name === paymentMode);
      if (account) {
        await updateDoc(doc(db, 'accounts', account.id), {
          balance: account.balance - amount,
          updatedAt: new Date().toISOString()
        });
      }

      setIsAddingStock(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'inventory/accounts');
    }
  };

  const handleDeleteBusiness = async (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Business',
      message: 'Are you sure you want to delete this business and all its data? This action cannot be undone.',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'businesses', id));
          if (activeBusiness?.id === id) {
            setActiveBusiness(businesses.find(b => b.id !== id) || null);
          }
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `businesses/${id}`);
        }
      }
    });
  };

  const handleUpdateSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const monthlyBudget = Number(formData.get('monthlyBudget'));
    const autoExpenseEnabled = formData.get('autoExpenseEnabled') === 'on';
    const autoExpenseAmount = Number(formData.get('autoExpenseAmount'));

    if (!settings) return;

    try {
      await updateDoc(doc(db, 'settings', settings.id), {
        monthlyBudget,
        autoExpenseEnabled,
        autoExpenseAmount
      });
      setAlertModal({
        isOpen: true,
        title: 'Success',
        message: 'Settings updated successfully!'
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `settings/${settings.id}`);
    }
  };

  const exportData = () => {
    const data = {
      business: activeBusiness,
      accounts,
      sales,
      expenses,
      inventory,
      settings
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeBusiness?.name}_backup_${format(new Date(), 'yyyy-MM-dd')}.json`;
    a.click();
  };

  const clearData = async () => {
    if (!activeBusiness) return;
    setConfirmModal({
      isOpen: true,
      title: 'Clear All Data',
      message: 'Are you sure you want to clear all transactions for this business? This cannot be undone.',
      onConfirm: async () => {
        try {
          const batch = writeBatch(db);
          
          sales.forEach(s => batch.delete(doc(db, 'sales', s.id)));
          expenses.forEach(e => batch.delete(doc(db, 'expenses', e.id)));
          inventory.forEach(i => batch.delete(doc(db, 'inventory', i.id)));
          
          // Reset accounts to 0
          accounts.forEach(acc => {
            batch.update(doc(db, 'accounts', acc.id), { balance: 0 });
          });

          await batch.commit();
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          setAlertModal({
            isOpen: true,
            title: 'Success',
            message: 'All data cleared successfully'
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'batch/clearData');
        }
      }
    });
  };

  const importData = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBusiness) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        
        // Basic validation
        if (!data.sales && !data.expenses && !data.inventory) {
          setAlertModal({
            isOpen: true,
            title: 'Error',
            message: 'Invalid backup file format'
          });
          return;
        }

        setConfirmModal({
          isOpen: true,
          title: 'Import Data',
          message: 'This will add the imported transactions to your current business and update account balances. Continue?',
          onConfirm: async () => {
            try {
              setIsImporting(true);
              const batch = writeBatch(db);

              // Import Sales
              if (Array.isArray(data.sales)) {
                data.sales.forEach((s: any) => {
                  const newDoc = doc(collection(db, 'sales'));
                  const { id, ...rest } = s;
                  batch.set(newDoc, { ...rest, businessId: activeBusiness.id });
                });
              }

              // Import Expenses
              if (Array.isArray(data.expenses)) {
                data.expenses.forEach((e: any) => {
                  const newDoc = doc(collection(db, 'expenses'));
                  const { id, ...rest } = e;
                  batch.set(newDoc, { ...rest, businessId: activeBusiness.id });
                });
              }

              // Import Inventory
              if (Array.isArray(data.inventory)) {
                data.inventory.forEach((i: any) => {
                  const newDoc = doc(collection(db, 'inventory'));
                  const { id, ...rest } = i;
                  batch.set(newDoc, { ...rest, businessId: activeBusiness.id });
                });
              }

              // Update Accounts if present - matching by name
              if (Array.isArray(data.accounts)) {
                data.accounts.forEach((acc: any) => {
                  const existingAcc = accounts.find(a => a.name === acc.name);
                  if (existingAcc) {
                    batch.update(doc(db, 'accounts', existingAcc.id), {
                      balance: acc.balance,
                      updatedAt: new Date().toISOString()
                    });
                  }
                });
              }

              // Update Settings if present
              if (data.settings && settings) {
                const { id, businessId, ...rest } = data.settings;
                batch.update(doc(db, 'settings', settings.id), rest);
              }

              await batch.commit();
              setConfirmModal(prev => ({ ...prev, isOpen: false }));
              setAlertModal({
                isOpen: true,
                title: 'Success',
                message: 'Data imported successfully!'
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, 'batch/importData');
            } finally {
              setIsImporting(false);
              e.target.value = ''; // Reset input
            }
          }
        });
      } catch (err) {
        setAlertModal({
          isOpen: true,
          title: 'Error',
          message: 'Failed to parse backup file'
        });
      }
    };
    reader.readAsText(file);
  };

  // --- Calculations ---

  const stats = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const todaySales = sales.filter(s => s.date === today).reduce((acc, s) => acc + s.amount, 0);
    const todayExpenses = expenses.filter(e => e.date === today).reduce((acc, e) => acc + e.amount, 0);
    const todayInventory = inventory.filter(i => i.date === today).reduce((acc, i) => acc + i.amount, 0);
    
    const totalSales = sales.reduce((acc, s) => acc + s.amount, 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
    const totalInventory = inventory.reduce((acc, i) => acc + i.amount, 0);

    return {
      today: {
        sales: todaySales,
        expenses: todayExpenses,
        inventory: todayInventory,
        profit: todaySales - (todayExpenses + todayInventory)
      },
      total: {
        sales: totalSales,
        expenses: totalExpenses,
        inventory: totalInventory,
        profit: totalSales - (totalExpenses + totalInventory)
      }
    };
  }, [sales, expenses, inventory]);

  const chartData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return format(d, 'yyyy-MM-dd');
    });

    return last7Days.map(date => {
      const daySales = sales.filter(s => s.date === date).reduce((acc, s) => acc + s.amount, 0);
      const dayExpenses = expenses.filter(e => e.date === date).reduce((acc, e) => acc + e.amount, 0);
      return {
        name: format(parseISO(date), 'EEE'),
        sales: daySales,
        expenses: dayExpenses,
        profit: daySales - dayExpenses
      };
    });
  }, [sales, expenses]);

  const historyRangeStats = useMemo(() => {
    if (!activeBusiness) return [];
    
    const start = new Date(historyDateFilter);
    const end = new Date(historyEndDateFilter);
    const days = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      days.push(format(new Date(d), 'yyyy-MM-dd'));
    }

    return days.map(date => {
      const daySales = sales.filter(s => s.date === date).reduce((acc, s) => acc + s.amount, 0);
      const dayExpenses = expenses.filter(e => e.date === date).reduce((acc, e) => acc + e.amount, 0);
      const dayInventory = inventory.filter(i => i.date === date).reduce((acc, i) => acc + i.amount, 0);
      const profit = daySales - (dayExpenses + dayInventory);
      
      return {
        date,
        displayDate: format(parseISO(date), 'dd MMM'),
        profit,
        sales: daySales,
        expenses: dayExpenses + dayInventory
      };
    });
  }, [sales, expenses, inventory, historyDateFilter, historyEndDateFilter, activeBusiness]);

  const analyticsChartData = useMemo(() => {
    if (!activeBusiness) return [];
    
    const start = new Date(analyticsRange.start);
    const end = new Date(analyticsRange.end);
    const days = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      days.push(format(new Date(d), 'yyyy-MM-dd'));
    }

    return days.map(date => {
      const daySales = sales.filter(s => s.date === date).reduce((acc, s) => acc + s.amount, 0);
      const dayExpenses = expenses.filter(e => e.date === date).reduce((acc, e) => acc + e.amount, 0);
      const dayInventory = inventory.filter(i => i.date === date).reduce((acc, i) => acc + i.amount, 0);
      const profit = daySales - (dayExpenses + dayInventory);
      
      return {
        date,
        displayDate: format(parseISO(date), 'dd MMM'),
        profit,
        sales: daySales,
        expenses: dayExpenses + dayInventory
      };
    });
  }, [sales, expenses, inventory, analyticsRange, activeBusiness]);

  // --- Render Helpers ---

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      if (isRegistering) {
        await registerManual(loginEmail, loginPassword);
      } else {
        await signInManual(loginEmail, loginPassword);
      }
    } catch (err: any) {
      console.error('Login error:', err);
      if (err.code === 'auth/email-already-in-use') {
        setLoginError('This email is already registered. Please login instead.');
      } else if (err.code === 'auth/weak-password') {
        setLoginError('Password should be at least 6 characters.');
      } else if (err.code === 'auth/invalid-email') {
        setLoginError('Please enter a valid email address.');
      } else if (err.code === 'auth/operation-not-allowed') {
        setLoginError('Email/Password login is not enabled in Firebase Console. Please enable it under Authentication > Sign-in method.');
      } else if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        setLoginError('Invalid email or password. Please check your credentials.');
      } else {
        setLoginError(`Error: ${err.message || 'Something went wrong. Please try again.'}`);
      }
    } finally {
      setLoginLoading(false);
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-[#f5f5f0]">
      <RefreshCw className="w-8 h-8 text-[#004d40] animate-spin" />
    </div>
  );

  if (!user) return (
    <div className="min-h-screen flex items-center justify-center bg-[#f5f5f0] p-4">
      <Card className="w-full max-w-md space-y-6 p-8">
        <div className="text-center space-y-4">
          <div className="w-20 h-20 bg-[#004d40] rounded-3xl flex items-center justify-center mx-auto shadow-lg">
            <Building2 className="w-10 h-10 text-[#fbc02d]" />
          </div>
          <div className="space-y-2">
            <h1 className="text-3xl font-bold text-[#004d40]">Smart Manager</h1>
            <p className="text-gray-500">Manage your business accounts with ease</p>
          </div>
        </div>

        <form onSubmit={handleManualLogin} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
              <Mail className="w-4 h-4" /> Email Address
            </label>
            <input 
              type="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-[#004d40] focus:border-transparent outline-none transition-all"
              placeholder="admin@smartmanager.com"
              required
            />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
              <Lock className="w-4 h-4" /> Password
            </label>
            <input 
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:ring-2 focus:ring-[#004d40] focus:border-transparent outline-none transition-all"
              placeholder="••••••••"
              required
            />
          </div>
          
          {loginError && (
            <p className="text-red-500 text-xs font-bold text-center">{loginError}</p>
          )}

          <Button type="submit" className="w-full py-4 text-lg" disabled={loginLoading}>
            {loginLoading ? (
              <RefreshCw className="w-6 h-6 animate-spin" />
            ) : (
              isRegistering ? 'Register' : 'Login'
            )}
          </Button>
        </form>

        <div className="text-center">
          <button 
            onClick={() => setIsRegistering(!isRegistering)}
            className="text-sm text-[#004d40] font-bold hover:underline"
          >
            {isRegistering ? 'Already have an account? Login' : "Don't have an account? Register"}
          </button>
        </div>

        <div className="relative py-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200"></div>
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-[#f5f5f0] px-2 text-gray-500">Or continue with</span>
          </div>
        </div>

        <Button onClick={signIn} variant="outline" className="w-full py-3">
          Login with Google
        </Button>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f5f0] pb-24">
      {/* Header */}
      <header className="bg-[#004d40] text-white p-4 sticky top-0 z-30 shadow-md">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-[#fbc02d] p-2 rounded-xl">
              <Building2 className="w-6 h-6 text-[#004d40]" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">
                {activeBusiness?.name || 'Smart Manager'}
              </h1>
              <p className="text-xs text-[#fbc02d]">Business Dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select 
              className="bg-white/10 text-white border-none rounded-lg px-2 py-1 text-sm outline-none max-w-[120px]"
              value={activeBusiness?.id || ''}
              onChange={(e) => {
                if (e.target.value === 'add') {
                  setIsAddingBusiness(true);
                } else {
                  const b = businesses.find(biz => biz.id === e.target.value);
                  if (b) setActiveBusiness(b);
                }
              }}
            >
              {businesses.map(b => <option key={b.id} value={b.id} className="text-black">{b.name}</option>)}
              <option value="add" className="text-black">+ Add New</option>
            </select>
            <Button variant="ghost" size="icon" onClick={logOut} className="text-white hover:bg-white/10">
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 space-y-6">
        {businesses.length === 0 ? (
          <Card className="text-center py-12 space-y-4">
            <Building2 className="w-16 h-16 text-gray-300 mx-auto" />
            <h2 className="text-xl font-bold">No Business Found</h2>
            <p className="text-gray-500">Create your first business to start tracking</p>
            <Button onClick={() => setIsAddingBusiness(true)}>Create Business</Button>
          </Card>
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                {/* Quick Actions */}
                <div className="grid grid-cols-3 gap-3">
                  <Button onClick={() => setIsAddingSale(true)} className="flex-col h-24 gap-1">
                    <TrendingUp className="w-6 h-6" />
                    <span className="text-xs">Sale</span>
                  </Button>
                  <Button onClick={() => setIsAddingExpense(true)} variant="outline" className="flex-col h-24 gap-1 border-[#004d40]">
                    <TrendingDown className="w-6 h-6" />
                    <span className="text-xs">Expense</span>
                  </Button>
                  <Button onClick={() => setIsAddingStock(true)} variant="secondary" className="flex-col h-24 gap-1">
                    <Package className="w-6 h-6" />
                    <span className="text-xs">Stock</span>
                  </Button>
                </div>

                {/* Today Stats */}
                <div className="grid grid-cols-2 gap-4">
                  <Card className="bg-emerald-50 border-emerald-100">
                    <p className="text-xs text-emerald-600 font-medium uppercase tracking-wider">Today Sales</p>
                    <p className="text-2xl font-bold text-emerald-700">{formatCurrency(stats.today.sales)}</p>
                  </Card>
                  <Card className="bg-red-50 border-red-100">
                    <p className="text-xs text-red-600 font-medium uppercase tracking-wider">Today Expense</p>
                    <p className="text-2xl font-bold text-red-700">{formatCurrency(stats.today.expenses)}</p>
                  </Card>
                </div>

                <Card className={cn(
                  'text-center py-6',
                  stats.today.profit >= 0 ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                )}>
                  <p className="text-sm opacity-80 uppercase tracking-widest font-bold">Today Profit/Loss</p>
                  <p className="text-4xl font-black">{formatCurrency(stats.today.profit)}</p>
                </Card>

                {/* Chart */}
                <Card className="h-64">
                  <h3 className="text-sm font-bold text-gray-700 mb-4">Last 7 Days Performance</h3>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} />
                      <YAxis hide />
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                        formatter={(value: number) => formatCurrency(value)}
                      />
                      <Bar dataKey="sales" fill="#004d40" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expenses" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Card>

                {/* Accounts Summary */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-gray-700">Accounts Balance</h3>
                  <div className="grid grid-cols-3 gap-3">
                    {accounts.map(acc => (
                      <Card key={acc.id} className="p-3">
                        <p className="text-[10px] text-gray-500 font-bold uppercase">{acc.name}</p>
                        <p className="text-sm font-bold text-[#004d40] truncate">{formatCurrency(acc.balance)}</p>
                      </Card>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-[#004d40]">History</h2>
                    <div className="flex items-center gap-2">
                      <input 
                        type="date" 
                        className="px-2 py-1 rounded-lg border border-gray-200 text-xs outline-none w-28"
                        value={historyDateFilter}
                        onChange={(e) => setHistoryDateFilter(e.target.value)}
                      />
                      <span className="text-gray-400 text-xs">to</span>
                      <input 
                        type="date" 
                        className="px-2 py-1 rounded-lg border border-gray-200 text-xs outline-none w-28"
                        value={historyEndDateFilter}
                        onChange={(e) => setHistoryEndDateFilter(e.target.value)}
                      />
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => setIsHistorySearchOpen(true)}
                        className="text-[#004d40] hover:bg-white/50"
                      >
                        <Search className="w-5 h-5" />
                      </Button>
                    </div>
                  </div>

                  {/* Quick Range Filters */}
                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    <Button 
                      variant="ghost" size="sm" className="text-[10px] bg-white border border-gray-100"
                      onClick={() => {
                        const d = format(new Date(), 'yyyy-MM-dd');
                        setHistoryDateFilter(d);
                        setHistoryEndDateFilter(d);
                      }}
                    >Today</Button>
                    <Button 
                      variant="ghost" size="sm" className="text-[10px] bg-white border border-gray-100"
                      onClick={() => {
                        const end = new Date();
                        const start = new Date();
                        start.setDate(start.getDate() - 7);
                        setHistoryDateFilter(format(start, 'yyyy-MM-dd'));
                        setHistoryEndDateFilter(format(end, 'yyyy-MM-dd'));
                      }}
                    >Last 7 Days</Button>
                    <Button 
                      variant="ghost" size="sm" className="text-[10px] bg-white border border-gray-100"
                      onClick={() => {
                        const end = new Date();
                        const start = new Date();
                        start.setMonth(start.getMonth() - 1);
                        setHistoryDateFilter(format(start, 'yyyy-MM-dd'));
                        setHistoryEndDateFilter(format(end, 'yyyy-MM-dd'));
                      }}
                    >Last Month</Button>
                  </div>
                  
                  {/* Sub Tabs */}
                  <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                    {['all', 'sales', 'expenses', 'stock', 'summary'].map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setHistorySubTab(tab as any)}
                        className={cn(
                          'px-4 py-2 rounded-xl text-xs font-bold uppercase whitespace-nowrap transition-all',
                          historySubTab === tab ? 'bg-[#004d40] text-[#fbc02d]' : 'bg-white text-gray-500 border border-gray-100'
                        )}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>
                
                <div className="space-y-3">
                  {historySubTab === 'summary' ? (
                    <div className="space-y-4">
                      {(() => {
                        const filteredSales = sales.filter(s => s.date >= historyDateFilter && s.date <= historyEndDateFilter);
                        const filteredExpenses = expenses.filter(e => e.date >= historyDateFilter && e.date <= historyEndDateFilter);
                        const filteredInventory = inventory.filter(i => i.date >= historyDateFilter && i.date <= historyEndDateFilter);

                        const totalSales = filteredSales.reduce((acc, s) => acc + s.amount, 0);
                        const totalExpenses = filteredExpenses.reduce((acc, e) => acc + e.amount, 0);
                        const totalStock = filteredInventory.reduce((acc, i) => acc + i.amount, 0);
                        const totalProfit = totalSales - (totalExpenses + totalStock);

                        return (
                          <Card className="space-y-4 p-6">
                            <h3 className="font-bold text-center border-b pb-2">
                              Range Summary: {formatDate(historyDateFilter)} - {formatDate(historyEndDateFilter)}
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-1">
                                <p className="text-[10px] text-gray-500 uppercase font-bold">Total Sales</p>
                                <p className="text-lg font-bold text-emerald-600">{formatCurrency(totalSales)}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] text-gray-500 uppercase font-bold">Total Expenses</p>
                                <p className="text-lg font-bold text-red-600">{formatCurrency(totalExpenses)}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] text-gray-500 uppercase font-bold">Total Stock</p>
                                <p className="text-lg font-bold text-blue-600">{formatCurrency(totalStock)}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] text-gray-500 uppercase font-bold">Net Profit</p>
                                <p className={cn('text-lg font-bold', totalProfit >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                                  {formatCurrency(totalProfit)}
                                </p>
                              </div>
                            </div>
                          </Card>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-50 text-[10px] uppercase font-bold text-gray-500">
                          <tr>
                            <th className="px-4 py-3">Title / Type</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-4 py-3 text-right">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {[...sales, ...expenses, ...inventory]
                            .filter(item => {
                              const matchesDate = item.date >= historyDateFilter && item.date <= historyEndDateFilter;
                              if (historySubTab === 'all') return matchesDate;
                              if (historySubTab === 'sales') return matchesDate && 'paymentMode' in item;
                              if (historySubTab === 'expenses') return matchesDate && 'category' in item;
                              if (historySubTab === 'stock') return matchesDate && !('paymentMode' in item) && !('category' in item);
                              return matchesDate;
                            })
                            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                            .map((item: any) => (
                              <tr key={item.id} className="text-sm">
                                <td className="px-4 py-3">
                                  <div className="flex flex-col">
                                    <span className="font-bold text-gray-800">
                                      {'paymentMode' in item ? 'Sale' : 
                                       'category' in item ? item.category : (item.productName || 'Stock')}
                                    </span>
                                    <span className="text-[10px] text-gray-400">
                                      {'paymentMode' in item ? item.paymentMode : 
                                       'category' in item ? 'Expense' : 'Inventory'}
                                    </span>
                                  </div>
                                </td>
                                <td className={cn(
                                  'px-4 py-3 text-right font-bold',
                                  'paymentMode' in item ? 'text-emerald-600' : 'text-red-600'
                                )}>
                                  {'paymentMode' in item ? '+' : '-'}{formatCurrency(item.amount)}
                                </td>
                                <td className="px-4 py-3 text-right text-gray-500 text-xs">
                                  {format(parseISO(item.date), 'dd/MM')}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                      {[...sales, ...expenses, ...inventory].filter(i => i.date >= historyDateFilter && i.date <= historyEndDateFilter).length === 0 && (
                        <div className="p-8 text-center text-gray-400 text-sm">
                          No transactions found for this range
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'accounts' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-[#004d40]">Accounts Management</h2>
                <div className="grid gap-4">
                  {accounts.map(acc => (
                    <Card key={acc.id} className="flex items-center justify-between p-6">
                      <div className="flex items-center gap-4">
                        <div className="bg-[#004d40] p-3 rounded-2xl">
                          <Wallet className="w-6 h-6 text-[#fbc02d]" />
                        </div>
                        <div>
                          <p className="text-lg font-bold text-[#004d40]">{acc.name}</p>
                          <p className="text-xs text-gray-500">Last updated: {formatDateTime(acc.updatedAt)}</p>
                        </div>
                      </div>
                      <p className="text-2xl font-black text-[#004d40]">{formatCurrency(acc.balance)}</p>
                    </Card>
                  ))}
                </div>
                
                <Card className="bg-[#004d40] text-white p-6">
                  <p className="text-sm opacity-80 uppercase tracking-widest font-bold">Total Cash Flow</p>
                  <p className="text-3xl font-black text-[#fbc02d]">
                    {formatCurrency(accounts.reduce((acc, a) => acc + a.balance, 0))}
                  </p>
                </Card>
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-[#004d40]">Settings</h2>
                
                <Card>
                  <form onSubmit={handleUpdateSettings} className="space-y-4">
                    <h3 className="font-bold border-b pb-2">Business Settings</h3>
                    <Input label="Monthly Budget (₹)" name="monthlyBudget" defaultValue={settings?.monthlyBudget} type="number" />
                    <div className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-medium">Auto Expense Deduction</p>
                        <p className="text-xs text-gray-500">Automatically deduct daily expenses from profit</p>
                      </div>
                      <input type="checkbox" name="autoExpenseEnabled" defaultChecked={settings?.autoExpenseEnabled} className="w-5 h-5 accent-[#004d40]" />
                    </div>
                    <Input label="Total Monthly Auto Expense (₹)" name="autoExpenseAmount" defaultValue={settings?.autoExpenseAmount} type="number" />
                    <Button type="submit" className="w-full">Save Settings</Button>
                  </form>
                </Card>

                <Card className="space-y-4">
                  <h3 className="font-bold border-b pb-2">Analytics & Reports</h3>
                  <Button 
                    onClick={() => setShowAnalytics(true)}
                    className="w-full bg-black text-[#fbc02d] border-2 border-[#fbc02d] hover:bg-gray-900"
                  >
                    View Profit/Loss Analytics
                  </Button>
                </Card>

                <Card className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Button variant="outline" onClick={exportData} className="w-full">
                      <Download className="w-4 h-4" /> Export
                    </Button>
                    <div className="relative">
                      <Button variant="outline" className="w-full" disabled={isImporting}>
                        <Upload className="w-4 h-4" /> {isImporting ? 'Importing...' : 'Import'}
                      </Button>
                      <input 
                        type="file" 
                        accept=".json" 
                        onChange={importData}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                        disabled={isImporting}
                      />
                    </div>
                  </div>
                  <Button 
                    onClick={clearData} 
                    variant="ghost" 
                    className="w-full text-red-500 hover:text-red-600 hover:bg-red-50 mt-2 text-xs font-bold"
                  >
                    Clear All Business Data
                  </Button>
                </Card>

                <Card className="space-y-4">
                  <h3 className="font-bold border-b pb-2 text-red-600">Danger Zone</h3>
                  <Button variant="danger" onClick={() => handleDeleteBusiness(activeBusiness!.id)} className="w-full">
                    <Trash2 className="w-4 h-4" /> Delete Business
                  </Button>
                </Card>
              </div>
            )}
          </>
        )}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-6 py-3 flex justify-between items-center z-40 max-w-4xl mx-auto rounded-t-3xl shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        <button onClick={() => setActiveTab('dashboard')} className={cn('flex flex-col items-center gap-1', activeTab === 'dashboard' ? 'text-[#004d40]' : 'text-gray-400')}>
          <LayoutDashboard className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Home</span>
        </button>
        <button onClick={() => setActiveTab('history')} className={cn('flex flex-col items-center gap-1', activeTab === 'history' ? 'text-[#004d40]' : 'text-gray-400')}>
          <History className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">History</span>
        </button>
        <button onClick={() => setActiveTab('accounts')} className={cn('flex flex-col items-center gap-1', activeTab === 'accounts' ? 'text-[#004d40]' : 'text-gray-400')}>
          <Wallet className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Accounts</span>
        </button>
        <button onClick={() => setActiveTab('settings')} className={cn('flex flex-col items-center gap-1', activeTab === 'settings' ? 'text-[#004d40]' : 'text-gray-400')}>
          <SettingsIcon className="w-6 h-6" />
          <span className="text-[10px] font-bold uppercase">Settings</span>
        </button>
      </nav>

      {/* Floating Total Profit/Loss */}
      <div className="fixed bottom-24 right-4 z-40">
        <motion.div 
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          className={cn(
            'px-4 py-2 rounded-2xl shadow-lg border-2 flex flex-col items-center',
            stats.total.profit >= 0 ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-red-50 border-red-500 text-red-700'
          )}
        >
          <span className="text-[10px] font-black uppercase leading-none mb-1">Total Profit</span>
          <span className="text-sm font-black">{formatCurrency(stats.total.profit)}</span>
        </motion.div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {isAddingBusiness && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
            <motion.div 
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Add New Business</h2>
                <Button variant="ghost" size="icon" onClick={() => setIsAddingBusiness(false)}>×</Button>
              </div>
              <form onSubmit={handleAddBusiness} className="space-y-4">
                <Input label="Business Name" name="name" placeholder="e.g. Star Gadgets" required />
                <Button type="submit" className="w-full py-4">Create Business</Button>
              </form>
            </motion.div>
          </div>
        )}

        {isAddingSale && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
            <motion.div 
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Add Sale</h2>
                <Button variant="ghost" size="icon" onClick={() => setIsAddingSale(false)}>×</Button>
              </div>
              <form onSubmit={handleAddSale} className="space-y-4">
                <Input label="Amount (₹)" name="amount" type="number" required />
                <Select label="Payment Mode" name="paymentMode" options={[
                  { label: 'Cash', value: 'Cash' },
                  { label: 'Bank', value: 'Bank' },
                  { label: 'UPI', value: 'UPI' }
                ]} />
                <Input label="Date" name="date" type="date" defaultValue={format(new Date(), 'yyyy-MM-dd')} required />
                <Button type="submit" className="w-full py-4">Save Sale</Button>
              </form>
            </motion.div>
          </div>
        )}

        {isAddingExpense && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
            <motion.div 
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Add Expense</h2>
                <Button variant="ghost" size="icon" onClick={() => setIsAddingExpense(false)}>×</Button>
              </div>
              <form onSubmit={handleAddExpense} className="space-y-4">
                <Input label="Amount (₹)" name="amount" type="number" required />
                <Select label="Category" name="category" options={[
                  { label: 'Rent', value: 'Rent' },
                  { label: 'Salary', value: 'Salary' },
                  { label: 'Transport', value: 'Transport' },
                  { label: 'Misc', value: 'Misc' }
                ]} />
                <Select label="Payment Mode" name="paymentMode" options={[
                  { label: 'Cash', value: 'Cash' },
                  { label: 'Bank', value: 'Bank' },
                  { label: 'UPI', value: 'UPI' }
                ]} />
                <Input label="Date" name="date" type="date" defaultValue={format(new Date(), 'yyyy-MM-dd')} required />
                <Button type="submit" className="w-full py-4">Save Expense</Button>
              </form>
            </motion.div>
          </div>
        )}

        {isAddingStock && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
            <motion.div 
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Add Stock</h2>
                <Button variant="ghost" size="icon" onClick={() => setIsAddingStock(false)}>×</Button>
              </div>
              <form onSubmit={handleAddStock} className="space-y-4">
                <Input label="Amount (₹)" name="amount" type="number" required />
                <Input label="Product Name (Optional)" name="productName" />
                <Input label="Quantity (Optional)" name="quantity" type="number" />
                <Select label="Payment Mode" name="paymentMode" options={[
                  { label: 'Cash', value: 'Cash' },
                  { label: 'Bank', value: 'Bank' },
                  { label: 'UPI', value: 'UPI' }
                ]} />
                <Input label="Date" name="date" type="date" defaultValue={format(new Date(), 'yyyy-MM-dd')} required />
                <Button type="submit" className="w-full py-4">Save Stock</Button>
              </form>
            </motion.div>
          </div>
        )}

        {/* Custom Confirm Modal */}
        {confirmModal.isOpen && (
          <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-4 text-center"
            >
              <h3 className="text-xl font-bold text-gray-900">{confirmModal.title}</h3>
              <p className="text-gray-600">{confirmModal.message}</p>
              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}>Cancel</Button>
                <Button variant="danger" className="flex-1" onClick={confirmModal.onConfirm}>Confirm</Button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Custom Alert Modal */}
        {alertModal.isOpen && (
          <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-4 text-center"
            >
              <h3 className="text-xl font-bold text-gray-900">{alertModal.title}</h3>
              <p className="text-gray-600">{alertModal.message}</p>
              <Button className="w-full" onClick={() => setAlertModal(prev => ({ ...prev, isOpen: false }))}>OK</Button>
            </motion.div>
          </div>
        )}

        {/* History Search Modal */}
        {isHistorySearchOpen && (
          <div className="fixed inset-0 bg-[#f5f5f0] z-[60] overflow-y-auto">
            <div className="max-w-4xl mx-auto p-4 space-y-6 pb-24">
              <header className="flex items-center justify-between sticky top-0 bg-[#f5f5f0] py-4 z-10 border-b">
                <div className="flex flex-col">
                  <h2 className="text-2xl font-bold text-[#004d40]">Daily Performance</h2>
                  <p className="text-xs text-gray-500">{formatDate(historyDateFilter)} - {formatDate(historyEndDateFilter)}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => {
                  setIsHistorySearchOpen(false);
                  setSelectedHistoryDay(null);
                }}>×</Button>
              </header>

              {!selectedHistoryDay ? (
                <div className="grid gap-3">
                  {historyRangeStats.map((day) => (
                    <Card 
                      key={day.date} 
                      className="flex items-center justify-between p-4 cursor-pointer active:scale-95 transition-all hover:border-[#004d40]"
                      onClick={() => setSelectedHistoryDay(day.date)}
                    >
                      <div className="flex flex-col">
                        <span className="font-bold text-gray-800">{format(parseISO(day.date), 'EEEE, dd MMM')}</span>
                        <div className="flex gap-2 text-[10px] uppercase font-bold">
                          <span className="text-emerald-600">S: {formatCurrency(day.sales)}</span>
                          <span className="text-red-600">E: {formatCurrency(day.expenses)}</span>
                        </div>
                      </div>
                      <div className={cn(
                        'px-3 py-1 rounded-lg font-bold text-sm',
                        day.profit >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                      )}>
                        {day.profit >= 0 ? '+' : ''}{formatCurrency(day.profit)}
                      </div>
                    </Card>
                  ))}
                  {historyRangeStats.length === 0 && (
                    <div className="text-center py-12 text-gray-400">No data for selected range</div>
                  )}
                </div>
              ) : (
                <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6">
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setSelectedHistoryDay(null)}>← Back to List</Button>
                  </div>
                  
                  <Card className={cn(
                    'text-center py-8',
                    (historyRangeStats.find(d => d.date === selectedHistoryDay)?.profit || 0) >= 0 
                      ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                  )}>
                    <p className="text-sm opacity-80 uppercase tracking-widest font-bold">Profit/Loss for {formatDate(selectedHistoryDay)}</p>
                    <p className="text-4xl font-black">
                      {formatCurrency(historyRangeStats.find(d => d.date === selectedHistoryDay)?.profit || 0)}
                    </p>
                  </Card>

                  <div className="space-y-4">
                    <h3 className="text-lg font-bold text-[#004d40]">Transaction Details</h3>
                    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-50 text-[10px] uppercase font-bold text-gray-500">
                          <tr>
                            <th className="px-4 py-3">Title</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {[...sales, ...expenses, ...inventory]
                            .filter(item => item.date === selectedHistoryDay)
                            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                            .map((item: any) => (
                              <tr key={item.id} className="text-sm">
                                <td className="px-4 py-3">
                                  <div className="flex flex-col">
                                    <span className="font-bold text-gray-800">
                                      {'paymentMode' in item ? 'Sale' : 
                                       'category' in item ? item.category : (item.productName || 'Stock')}
                                    </span>
                                    <span className="text-[10px] text-gray-400">
                                      {'paymentMode' in item ? item.paymentMode : 
                                       'category' in item ? 'Expense' : 'Inventory'}
                                    </span>
                                  </div>
                                </td>
                                <td className={cn(
                                  'px-4 py-3 text-right font-bold',
                                  'paymentMode' in item ? 'text-emerald-600' : 'text-red-600'
                                )}>
                                  {'paymentMode' in item ? '+' : '-'}{formatCurrency(item.amount)}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                      {[...sales, ...expenses, ...inventory].filter(i => i.date === selectedHistoryDay).length === 0 && (
                        <div className="p-8 text-center text-gray-400 text-sm">
                          No transactions found for this day
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        )}

        {/* Analytics Modal */}
        {showAnalytics && (
          <div className="fixed inset-0 bg-[#f5f5f0] z-[60] overflow-y-auto">
            <div className="max-w-4xl mx-auto p-4 space-y-6 pb-24">
              <header className="flex items-center justify-between sticky top-0 bg-[#f5f5f0] py-4 z-10 border-b">
                <h2 className="text-2xl font-bold text-[#004d40]">Profit/Loss Analytics</h2>
                <Button variant="ghost" size="icon" onClick={() => {
                  setShowAnalytics(false);
                  setSelectedDayHistory(null);
                }}>×</Button>
              </header>

              <Card className="space-y-4">
                <div className="flex items-center gap-4">
                  <Input 
                    label="Start Date" 
                    type="date" 
                    value={analyticsRange.start} 
                    onChange={(e) => setAnalyticsRange(prev => ({ ...prev, start: e.target.value }))} 
                  />
                  <Input 
                    label="End Date" 
                    type="date" 
                    value={analyticsRange.end} 
                    onChange={(e) => setAnalyticsRange(prev => ({ ...prev, end: e.target.value }))} 
                  />
                </div>
              </Card>

              <Card className="h-80">
                <h3 className="font-bold text-gray-700 mb-4">Profit/Loss Trend (Click bar for history)</h3>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart 
                    data={analyticsChartData}
                    onClick={(data) => {
                      if (data && data.activeLabel) {
                        const clickedDay = analyticsChartData.find(d => d.displayDate === data.activeLabel)?.date;
                        if (clickedDay) setSelectedDayHistory(clickedDay);
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="displayDate" axisLine={false} tickLine={false} />
                    <YAxis hide />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                      formatter={(value: number) => formatCurrency(value)}
                    />
                    <Bar dataKey="profit">
                      {analyticsChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.profit >= 0 ? '#10b981' : '#ef4444'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              {selectedDayHistory && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold">History for {formatDate(selectedDayHistory)}</h3>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedDayHistory(null)}>Clear Selection</Button>
                  </div>
                  <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-gray-50 text-[10px] uppercase font-bold text-gray-500">
                        <tr>
                          <th className="px-4 py-3">Title</th>
                          <th className="px-4 py-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {[...sales, ...expenses, ...inventory]
                          .filter(item => item.date === selectedDayHistory)
                          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                          .map((item: any) => (
                            <tr key={item.id} className="text-sm">
                              <td className="px-4 py-3">
                                <div className="flex flex-col">
                                  <span className="font-bold text-gray-800">
                                    {'paymentMode' in item ? 'Sale' : 
                                     'category' in item ? item.category : (item.productName || 'Stock')}
                                  </span>
                                  <span className="text-[10px] text-gray-400">
                                    {'paymentMode' in item ? item.paymentMode : 
                                     'category' in item ? 'Expense' : 'Inventory'}
                                  </span>
                                </div>
                              </td>
                              <td className={cn(
                                'px-4 py-3 text-right font-bold',
                                'paymentMode' in item ? 'text-emerald-600' : 'text-red-600'
                              )}>
                                {'paymentMode' in item ? '+' : '-'}{formatCurrency(item.amount)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                    {[...sales, ...expenses, ...inventory].filter(i => i.date === selectedDayHistory).length === 0 && (
                      <div className="p-8 text-center text-gray-400 text-sm">
                        No transactions found for this day
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

