import { Member, Expense, MemberBalance, TransferSuggestion } from './types';

/**
 * Calculates how much each member spent, their fair share, and net balance.
 */
export function calculateBalances(members: Member[], expenses: Expense[]): MemberBalance[] {
  // Map memberId -> stats
  const balanceMap = new Map<string, { totalPaid: number; fairShare: number; name: string; isArchived?: boolean }>();
  
  members.forEach(member => {
    balanceMap.set(member.id, {
      totalPaid: 0,
      fairShare: 0,
      name: member.name,
      isArchived: member.isArchived
    });
  });

  // Calculate based on expenses
  expenses.forEach(expense => {
    // 1. Add out-of-pocket payment to the payer
    let payerStats = balanceMap.get(expense.paidById);
    if (!payerStats) {
      payerStats = { totalPaid: 0, fairShare: 0, name: expense.paidByName || 'Thành viên cũ', isArchived: true };
      balanceMap.set(expense.paidById, payerStats);
    }
    payerStats.totalPaid += expense.amount;

    // 2. Distribute the expense cost based on weights if defined, else equally
    if (expense.splitWithIds && expense.splitWithIds.length > 0) {
      const weights = expense.splitWeights || {};
      let totalWeight = 0;
      expense.splitWithIds.forEach(id => {
        const w = weights[id] !== undefined ? weights[id] : 1.0;
        totalWeight += w;
      });

      if (totalWeight > 0) {
        expense.splitWithIds.forEach(id => {
          const w = weights[id] !== undefined ? weights[id] : 1.0;
          const splitCost = (expense.amount * w) / totalWeight;
          let participantStats = balanceMap.get(id);
          if (!participantStats) {
            const foundMem = members.find(m => m.id === id);
            participantStats = { totalPaid: 0, fairShare: 0, name: foundMem?.name || 'Thành viên cũ', isArchived: true };
            balanceMap.set(id, participantStats);
          }
          participantStats.fairShare += splitCost;
        });
      }
    }
  });

  // Build the list of member balances
  const result: MemberBalance[] = [];
  balanceMap.forEach((stats, memberId) => {
    const netBalance = stats.totalPaid - stats.fairShare;
    // Show active members, OR archived members if they still have non-zero balance
    if (!stats.isArchived || Math.abs(netBalance) > 0.01) {
      result.push({
        memberId: memberId,
        memberName: stats.name + (stats.isArchived ? ' (Đã rời phòng)' : ''),
        totalPaid: stats.totalPaid,
        fairShare: stats.fairShare,
        netBalance: netBalance
      });
    }
  });

  return result;
}

/**
 * Generates transfer suggestions to resolve debts using a greedy algorithm.
 * This determines "Who should pay Whom how much" to settle all balances.
 */
export function calculateTransfers(balances: MemberBalance[]): TransferSuggestion[] {
  // Deep copy to avoid mutating the original balances
  const debtors = balances
    .filter(b => b.netBalance < -0.1) // Owe money
    .map(b => ({ ...b }))
    .sort((a, b) => a.netBalance - b.netBalance); // Sort ascending (most negative first)

  const creditors = balances
    .filter(b => b.netBalance > 0.1) // Get money back
    .map(b => ({ ...b }))
    .sort((a, b) => b.netBalance - a.netBalance); // Sort descending (most positive first)

  const suggestions: TransferSuggestion[] = [];

  let dIndex = 0;
  let cIndex = 0;

  while (dIndex < debtors.length && cIndex < creditors.length) {
    const debtor = debtors[dIndex];
    const creditor = creditors[cIndex];

    const oweAmount = -debtor.netBalance;
    const receiveAmount = creditor.netBalance;

    // The transfer amount is the minimum of what's owed and what's to be received
    const transferAmount = Math.min(oweAmount, receiveAmount);

    if (transferAmount > 0.1) {
      suggestions.push({
        fromId: debtor.memberId,
        fromName: debtor.memberName,
        toId: creditor.memberId,
        toName: creditor.memberName,
        amount: Math.round(transferAmount) // Round to whole VND
      });

      // Update remaining balances
      debtor.netBalance += transferAmount;
      creditor.netBalance -= transferAmount;
    }

    // Move pointers if balance is settled
    if (Math.abs(debtor.netBalance) < 0.1) {
      dIndex++;
    }
    if (Math.abs(creditor.netBalance) < 0.1) {
      cIndex++;
    }
  }

  return suggestions;
}

/**
 * Formats Vietnamese Dong (VND) currency
 */
export function formatVND(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND'
  }).format(value);
}

/**
 * Generates a random alphanumeric ID
 */
export function generateId(length = 8): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}
