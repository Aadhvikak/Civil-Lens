import { db } from './firebase';
import {
  doc,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  orderBy,
} from 'firebase/firestore';

// Define the bill data interface
interface BillData {
  id: string;
  congress: number;
  billType: string;
  number: number;
  latestActionDate: string | null;
  latestActionText: string;
  simpleTitle: string;
  summary: string;
  userId: string;
  savedAt: string;
}

export const saveBill = async (bill: BillData) => {
  // Clean the data before saving
  const cleanBill = {
    ...bill,
    // Ensure numbers are valid
    congress: Number(bill.congress) || 0,
    number: Number(bill.number) || 0,
    // Ensure strings are valid
    billType: bill.billType || '',
    latestActionDate: bill.latestActionDate || null,
    latestActionText: bill.latestActionText || '',
    simpleTitle: bill.simpleTitle || 'Untitled Bill',
    summary: bill.summary || 'No summary available',
    userId: bill.userId || 'anonymous',
    savedAt: bill.savedAt || new Date().toISOString(),
  };

  const ref = doc(db, 'savedBills', `${cleanBill.userId}_${cleanBill.id}`);
  await setDoc(ref, cleanBill);
};

export const removeBill = async (userId: string, id: string) => {
  const ref = doc(db, 'savedBills', `${userId}_${id}`);
  await deleteDoc(ref);
};

export const getSavedBills = async (userId: string) => {
  const q = query(
    collection(db, 'savedBills'),
    where('userId', '==', userId),
    orderBy('savedAt', 'desc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export async function fetchSavedBillsForUser(userId: string) {
  return getSavedBills(userId);
}

export function subscribeSavedBillsForUser(userId: string, onUpdate: (items: any[]) => void) {
  const q = query(
    collection(db, 'savedBills'),
    where('userId', '==', userId),
    orderBy('savedAt', 'desc')
  );
  const unsub = onSnapshot(q, (snapshot) => {
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    onUpdate(items);
  });
  return unsub;
}
