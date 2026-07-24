export interface Group {
  id: string;
  name: string;
  passcode: string; // passcode for access control
  createdAt: string;
}

export interface Member {
  id: string;
  groupId: string;
  name: string;
  createdAt: string;
  isArchived?: boolean; // True if member left the room / was archived
}

export interface Expense {
  id: string;
  groupId: string;
  description: string;
  amount: number;
  paidById: string; // Who paid
  paidByName: string; // Cache name
  date: string; // YYYY-MM-DD
  splitWithIds: string[]; // List of member IDs to split with
  splitWeights?: Record<string, number>; // Custom split weights for members, e.g. { memberId: 0.5, memberId2: 1.0 }
  createdAt: string;
  isSettled?: boolean; // Flag if expense was settled
  settledAt?: string; // Date-time of settlement
}

export interface MemberBalance {
  memberId: string;
  memberName: string;
  totalPaid: number;      // How much they paid out of pocket
  fairShare: number;      // How much they should pay based on splits
  netBalance: number;     // totalPaid - fairShare (> 0 means they should receive, < 0 means they owe)
}

export interface TransferSuggestion {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}
