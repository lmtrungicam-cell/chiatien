import React, { useState, useEffect } from 'react';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  addDoc, 
  deleteDoc, 
  writeBatch,
  query,
  where,
  onSnapshot,
  updateDoc
} from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Receipt, 
  History, 
  TrendingUp, 
  Plus, 
  Trash2, 
  Copy, 
  LogOut, 
  Share2, 
  Check, 
  CheckSquare, 
  Square, 
  DollarSign, 
  AlertCircle, 
  ArrowRight, 
  Lock, 
  PlusCircle, 
  Calendar, 
  Info, 
  Sparkles,
  RefreshCw,
  Eye,
  EyeOff,
  Edit2,
  Pencil,
  X,
  UserX,
  RotateCcw,
  Filter
} from 'lucide-react';
import { db } from './firebase';
import { Group, Member, Expense, MemberBalance, TransferSuggestion } from './types';
import { calculateBalances, calculateTransfers, formatVND, generateId } from './utils';

export default function App() {
  // Authentication & Group States
  const [groupId, setGroupId] = useState<string>(() => {
    // Try to get groupId from URL query first, then localStorage
    const params = new URLSearchParams(window.location.search);
    const urlGroupId = params.get('groupId');
    if (urlGroupId) return urlGroupId;
    return localStorage.getItem('roommate_group_id') || '';
  });
  
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // UI Navigation
  const [currentTab, setCurrentTab] = useState<'reports' | 'add-expense' | 'history' | 'members'>('reports');
  const [lobbyTab, setLobbyTab] = useState<'join' | 'create'>('join');

  // Input states for Group creation/joining
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupPasscode, setNewGroupPasscode] = useState('');
  const [newCustomGroupId, setNewCustomGroupId] = useState('');
  const [joinGroupId, setJoinGroupId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('groupId') || '';
  });
  const [joinPasscode, setJoinPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);

  // Input states inside the Group
  const [newMemberName, setNewMemberName] = useState('');
  
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expensePayerId, setExpensePayerId] = useState('');
  const [expenseSplitWith, setExpenseSplitWith] = useState<string[]>([]);
  const [expenseSplitWeights, setExpenseSplitWeights] = useState<Record<string, number>>({});
  
  // Filter inside history
  const [historySearch, setHistorySearch] = useState('');
  const [historyPayerFilter, setHistoryPayerFilter] = useState('all');
  const [historySplitFilter, setHistorySplitFilter] = useState('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'active' | 'settled'>('all');

  // Utility feedback
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState<string | null>(null);
  const [deleteMemberConfirmation, setDeleteMemberConfirmation] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [showLeaveConfirmation, setShowLeaveConfirmation] = useState(false);
  const [submittingMember, setSubmittingMember] = useState(false);
  const [submittingExpense, setSubmittingExpense] = useState(false);

  // Editing Expense States
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editPayerId, setEditPayerId] = useState('');
  const [editSplitWith, setEditSplitWith] = useState<string[]>([]);
  const [editSplitWeights, setEditSplitWeights] = useState<Record<string, number>>({});
  const [submittingEdit, setSubmittingEdit] = useState(false);

  // Group Name Editing States
  const [isEditingGroupName, setIsEditingGroupName] = useState(false);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [submittingGroupName, setSubmittingGroupName] = useState(false);
  const [groupNameError, setGroupNameError] = useState<string | null>(null);

  // Reset / Settlement Confirmation States
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const [submittingReset, setSubmittingReset] = useState(false);

  // Parse URL query parameter for group auto-join view
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlGroupId = params.get('groupId');
    if (urlGroupId) {
      setJoinGroupId(urlGroupId);
    }
  }, []);

  // Sync group credentials to local storage
  useEffect(() => {
    if (groupId) {
      localStorage.setItem('roommate_group_id', groupId);
    } else {
      localStorage.removeItem('roommate_group_id');
    }
  }, [groupId]);

  // Firestore Real-time Listeners (Scoped to active Group ID)
  useEffect(() => {
    if (!groupId) {
      setGroup(null);
      setMembers([]);
      setExpenses([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setAuthError('');

    // 1. Listen to Group Document
    const groupRef = doc(db, 'groups', groupId);
    const unsubGroup = onSnapshot(groupRef, (snapshot) => {
      if (snapshot.exists()) {
        setGroup(snapshot.data() as Group);
      } else {
        // If group doesn't exist, log out
        setGroup(null);
        setGroupId('');
      }
    }, (err) => {
      console.error("Error loading group:", err);
      setAuthError("Không thể tải thông tin phòng. Vui lòng kiểm tra kết nối mạng.");
      setLoading(false);
    });

    // 2. Listen to Room Members
    const membersRef = collection(db, 'members');
    const membersQuery = query(membersRef, where('groupId', '==', groupId));
    const unsubMembers = onSnapshot(membersQuery, (snapshot) => {
      const list: Member[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as Member);
      });
      list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      setMembers(list);
    });

    // 3. Listen to Expenses
    const expensesRef = collection(db, 'expenses');
    const expensesQuery = query(expensesRef, where('groupId', '==', groupId));
    const unsubExpenses = onSnapshot(expensesQuery, (snapshot) => {
      const list: Expense[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as Expense);
      });
      // Sort by spending date descending, then created date descending
      list.sort((a, b) => {
        const dateCompare = b.date.localeCompare(a.date);
        if (dateCompare !== 0) return dateCompare;
        return b.createdAt.localeCompare(a.createdAt);
      });
      setExpenses(list);
      setLoading(false);
    });

    return () => {
      unsubGroup();
      unsubMembers();
      unsubExpenses();
    };
  }, [groupId]);

  // Derived active vs archived members
  const activeMembers = members.filter(m => !m.isArchived);
  const archivedMembers = members.filter(m => m.isArchived);

  // Set default payer when active members list loads or updates
  useEffect(() => {
    if (activeMembers.length > 0 && !expensePayerId) {
      setExpensePayerId(activeMembers[0].id);
    }
    // Default split with active members
    if (activeMembers.length > 0 && expenseSplitWith.length === 0) {
      setExpenseSplitWith(activeMembers.map(m => m.id));
      const initialWeights: Record<string, number> = {};
      activeMembers.forEach(m => {
        initialWeights[m.id] = 1.0;
      });
      setExpenseSplitWeights(initialWeights);
    }
  }, [activeMembers, expensePayerId, expenseSplitWith]);

  // Filter active and settled expenses
  const activeExpenses = expenses.filter(e => !e.isSettled);
  const settledExpenses = expenses.filter(e => e.isSettled);

  // Calculations derived from state
  const balances = calculateBalances(members, activeExpenses);
  const transfers = calculateTransfers(balances);
  const totalRoomExpense = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const averageExpense = activeMembers.length > 0 ? Math.round(totalRoomExpense / activeMembers.length) : 0;

  // Actions: Create a New Group
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      setAuthError('Vui lòng nhập tên phòng trọ');
      return;
    }
    if (!newGroupPasscode.trim()) {
      setAuthError('Vui lòng nhập mật khẩu phòng trọ');
      return;
    }

    setLoading(true);
    setAuthError('');
    try {
      let generatedIdString = '';
      const customIdClean = newCustomGroupId.trim().toLowerCase();
      if (customIdClean) {
        if (customIdClean.length < 3) {
          setAuthError('Mã phòng tự chọn phải có ít nhất 3 ký tự.');
          setLoading(false);
          return;
        }
        // Check if group ID exists
        const groupDocRef = doc(db, 'groups', customIdClean);
        const groupDoc = await getDoc(groupDocRef);
        if (groupDoc.exists()) {
          setAuthError(`Mã phòng "${customIdClean}" đã có người sử dụng. Vui lòng chọn mã khác.`);
          setLoading(false);
          return;
        }
        generatedIdString = customIdClean;
      } else {
        generatedIdString = 'room_' + generateId(8);
      }

      const newGroup: Group = {
        id: generatedIdString,
        name: newGroupName.trim(),
        passcode: newGroupPasscode.trim(),
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'groups', generatedIdString), newGroup);
      
      // Auto-add 1 default member to avoid immediate empty state
      const firstMemberId = 'mem_' + generateId(8);
      const defaultMember: Member = {
        id: firstMemberId,
        groupId: generatedIdString,
        name: "Thành viên 1",
        createdAt: new Date().toISOString()
      };
      await setDoc(doc(db, 'members', firstMemberId), defaultMember);

      setGroupId(generatedIdString);
      setNewGroupName('');
      setNewGroupPasscode('');
      setNewCustomGroupId('');
      setCurrentTab('reports');
    } catch (err) {
      console.error("Error creating group:", err);
      setAuthError('Đã xảy ra lỗi khi tạo phòng. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // Actions: Join an Existing Group
  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinGroupId.trim()) {
      setAuthError('Vui lòng nhập Mã phòng');
      return;
    }
    if (!joinPasscode.trim()) {
      setAuthError('Vui lòng nhập Mật khẩu');
      return;
    }

    setLoading(true);
    setAuthError('');
    try {
      const cleanGroupId = joinGroupId.trim();
      const groupDocRef = doc(db, 'groups', cleanGroupId);
      const groupDoc = await getDoc(groupDocRef);

      if (!groupDoc.exists()) {
        setAuthError('Không tìm thấy phòng với mã ID này.');
        setLoading(false);
        return;
      }

      const groupData = groupDoc.data() as Group;
      if (groupData.passcode !== joinPasscode.trim()) {
        setAuthError('Mật khẩu phòng không chính xác.');
        setLoading(false);
        return;
      }

      setGroupId(cleanGroupId);
      setJoinPasscode('');
      // Clean query parameter in browser URL without refreshing the page
      window.history.replaceState({}, document.title, window.location.pathname);
      setCurrentTab('reports');
    } catch (err) {
      console.error("Error joining group:", err);
      setAuthError('Đã xảy ra lỗi khi kết nối. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // Actions: Load Demo Group
  const handleLoadDemo = async () => {
    setLoading(true);
    setAuthError('');
    try {
      const demoId = 'demo_' + generateId(6);
      const demoGroup: Group = {
        id: demoId,
        name: "Phòng Trọ 402 (Phòng Mẫu)",
        passcode: "123456",
        createdAt: new Date().toISOString()
      };

      // 1. Create Group Doc
      await setDoc(doc(db, 'groups', demoId), demoGroup);

      // 2. Add 4 Roommates
      const sampleNames = ["Minh An", "Thanh Bình", "Quốc Cường", "Thu Dung"];
      const memberIds = sampleNames.map(() => 'mem_' + generateId(8));
      
      const batch = writeBatch(db);
      
      memberIds.forEach((id, idx) => {
        const memberDocRef = doc(db, 'members', id);
        batch.set(memberDocRef, {
          id: id,
          groupId: demoId,
          name: sampleNames[idx],
          createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3 + idx * 1000).toISOString()
        });
      });

      // 3. Add 4 Expenses
      const expensesSample = [
        {
          desc: "Tiền điện tháng này",
          amount: 1200000,
          payerIdx: 0, // Minh An
          splitWith: [0, 1, 2, 3], // all
          dayOffset: -3
        },
        {
          desc: "Tiền nước + Internet",
          amount: 360000,
          payerIdx: 1, // Thanh Bình
          splitWith: [0, 1, 2, 3],
          dayOffset: -2
        },
        {
          desc: "Bình ga nấu ăn chung",
          amount: 420000,
          payerIdx: 2, // Quốc Cường
          splitWith: [0, 1, 2, 3],
          dayOffset: -1
        },
        {
          desc: "Đi chợ mua rau thịt ăn tối",
          amount: 240000,
          payerIdx: 3, // Thu Dung
          splitWith: [0, 1, 2, 3],
          dayOffset: 0
        },
        {
          desc: "Gia vị chung (Cường đi vắng)",
          amount: 90000,
          payerIdx: 0, // Minh An
          splitWith: [0, 1, 3], // An, Bình, Dung
          dayOffset: 0
        }
      ];

      expensesSample.forEach((exp, idx) => {
        const expId = 'exp_' + generateId(8);
        const expDocRef = doc(db, 'expenses', expId);
        
        const dateStr = new Date(Date.now() + 1000 * 60 * 60 * 24 * exp.dayOffset)
          .toISOString().split('T')[0];

        batch.set(expDocRef, {
          id: expId,
          groupId: demoId,
          description: exp.desc,
          amount: exp.amount,
          paidById: memberIds[exp.payerIdx],
          paidByName: sampleNames[exp.payerIdx],
          date: dateStr,
          splitWithIds: exp.splitWith.map(i => memberIds[i]),
          createdAt: new Date(Date.now() + idx * 1000).toISOString()
        });
      });

      await batch.commit();
      
      // Select Group
      setGroupId(demoId);
      setCurrentTab('reports');
    } catch (err) {
      console.error("Error setting up demo group:", err);
      setAuthError('Không thể tạo phòng mẫu. Vui lòng kiểm tra kết nối mạng.');
    } finally {
      setLoading(false);
    }
  };

  // Actions: Add Member
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;

    setSubmittingMember(true);
    setMemberError(null);
    try {
      const newId = 'mem_' + generateId(8);
      const newMember: Member = {
        id: newId,
        groupId: groupId,
        name: newMemberName.trim(),
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'members', newId), newMember);
      setNewMemberName('');
    } catch (err) {
      console.error("Error adding member:", err);
      setMemberError("Lỗi khi thêm thành viên. Vui lòng thử lại.");
    } finally {
      setSubmittingMember(false);
    }
  };

  // Actions: Archive/Remove Member (Soft delete so history is preserved)
  const handleDeleteMember = async (memberId: string) => {
    setMemberError(null);
    try {
      await updateDoc(doc(db, 'members', memberId), {
        isArchived: true
      });
      // Remove from active split selection lists
      setExpenseSplitWith(prev => prev.filter(id => id !== memberId));
      if (expensePayerId === memberId) {
        const remaining = activeMembers.filter(m => m.id !== memberId);
        setExpensePayerId(remaining.length > 0 ? remaining[0].id : '');
      }
      setDeleteMemberConfirmation(null);
    } catch (err) {
      console.error("Error archiving member:", err);
      setMemberError("Lỗi khi chuyển trạng thái thành viên. Vui lòng thử lại.");
    }
  };

  // Actions: Restore Member
  const handleRestoreMember = async (memberId: string) => {
    setMemberError(null);
    try {
      await updateDoc(doc(db, 'members', memberId), {
        isArchived: false
      });
    } catch (err) {
      console.error("Error restoring member:", err);
      setMemberError("Lỗi khi khôi phục thành viên. Vui lòng thử lại.");
    }
  };

  // Actions: Add Expense
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanDesc = expenseDesc.trim();
    const cleanAmount = parseInt(expenseAmount.replace(/[^0-9]/g, ''), 10);

    if (!cleanDesc) {
      alert("Vui lòng nhập nội dung chi tiêu!");
      return;
    }
    if (isNaN(cleanAmount) || cleanAmount <= 0) {
      alert("Vui lòng nhập số tiền hợp lệ lớn hơn 0!");
      return;
    }
    if (!expensePayerId) {
      alert("Vui lòng chọn người thanh toán!");
      return;
    }
    if (expenseSplitWith.length === 0) {
      alert("Vui lòng chọn ít nhất 1 thành viên để chia tiền!");
      return;
    }

    setSubmittingExpense(true);
    try {
      const payerObj = members.find(m => m.id === expensePayerId);
      const payerName = payerObj ? payerObj.name : "Thành viên";

      const newExpenseId = 'exp_' + generateId(8);
      const newExpense: Expense = {
        id: newExpenseId,
        groupId: groupId,
        description: cleanDesc,
        amount: cleanAmount,
        paidById: expensePayerId,
        paidByName: payerName,
        date: expenseDate,
        splitWithIds: [...expenseSplitWith],
        splitWeights: expenseSplitWith.reduce((acc, id) => {
          acc[id] = expenseSplitWeights[id] !== undefined ? expenseSplitWeights[id] : 1.0;
          return acc;
        }, {} as Record<string, number>),
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'expenses', newExpenseId), newExpense);
      
      // Reset forms
      setExpenseDesc('');
      setExpenseAmount('');
      // Navigate to reports to see calculations
      setCurrentTab('reports');
    } catch (err) {
      console.error("Error adding expense:", err);
      alert("Có lỗi xảy ra khi ghi nhận khoản chi.");
    } finally {
      setSubmittingExpense(false);
    }
  };

  // Actions: Start Editing Expense
  const handleStartEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setEditDesc(expense.description);
    setEditAmount(expense.amount.toLocaleString('vi-VN'));
    setEditDate(expense.date);
    setEditPayerId(expense.paidById);
    setEditSplitWith(expense.splitWithIds || []);
    setEditSplitWeights(expense.splitWeights || {});
  };

  // Actions: Toggle Split Member in Edit Form
  const toggleEditSplitMember = (memberId: string) => {
    if (editSplitWith.includes(memberId)) {
      setEditSplitWith(prev => prev.filter(id => id !== memberId));
    } else {
      setEditSplitWith(prev => [...prev, memberId]);
      setEditSplitWeights(prev => ({
        ...prev,
        [memberId]: 1.0
      }));
    }
  };

  // Actions: Toggle All Split Members in Edit Form
  const toggleEditAllSplitMembers = () => {
    if (editSplitWith.length === activeMembers.length) {
      setEditSplitWith([]);
    } else {
      setEditSplitWith(activeMembers.map(m => m.id));
      const defaultWeights: Record<string, number> = {};
      activeMembers.forEach(m => {
        defaultWeights[m.id] = 1.0;
      });
      setEditSplitWeights(defaultWeights);
    }
  };

  // Actions: Save Expense Edits
  const handleSaveEditExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;

    if (!editDesc.trim()) {
      alert("Vui lòng nhập tên khoản chi.");
      return;
    }

    const cleanAmount = parseFloat(editAmount.replace(/[^0-9]/g, ''));
    if (isNaN(cleanAmount) || cleanAmount <= 0) {
      alert("Vui lòng nhập số tiền hợp lệ lớn hơn 0.");
      return;
    }

    if (!editPayerId) {
      alert("Vui lòng chọn người đã trả khoản tiền này.");
      return;
    }

    if (editSplitWith.length === 0) {
      alert("Vui lòng chọn ít nhất 1 người để chia tiền.");
      return;
    }

    setSubmittingEdit(true);
    try {
      const payerObj = members.find(m => m.id === editPayerId);
      const payerName = payerObj ? payerObj.name : "Thành viên";

      const updatedData: Partial<Expense> = {
        description: editDesc.trim(),
        amount: cleanAmount,
        paidById: editPayerId,
        paidByName: payerName,
        date: editDate,
        splitWithIds: [...editSplitWith],
        splitWeights: editSplitWith.reduce((acc, id) => {
          acc[id] = editSplitWeights[id] !== undefined ? editSplitWeights[id] : 1.0;
          return acc;
        }, {} as Record<string, number>),
      };

      await updateDoc(doc(db, 'expenses', editingExpense.id), updatedData);
      setEditingExpense(null);
    } catch (err) {
      console.error("Error updating expense:", err);
      alert("Có lỗi xảy ra khi cập nhật khoản chi.");
    } finally {
      setSubmittingEdit(false);
    }
  };

  // Actions: Delete Expense
  const handleDeleteExpense = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'expenses', id));
      setDeleteConfirmation(null);
    } catch (err) {
      console.error("Error deleting expense:", err);
      alert("Lỗi khi xóa khoản chi tiêu.");
    }
  };

  // Actions: Log Out / Leave Room
  const handleLeaveGroup = () => {
    setShowLeaveConfirmation(true);
  };

  const confirmLeaveGroup = () => {
    setGroupId('');
    localStorage.removeItem('roommate_group_id');
    setGroup(null);
    setMembers([]);
    setExpenses([]);
    setShowLeaveConfirmation(false);
  };

  // Actions: Copy Share Link
  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}?groupId=${groupId}`;
    navigator.clipboard.writeText(shareUrl)
      .then(() => {
        setCopyFeedback(true);
        setTimeout(() => setCopyFeedback(false), 2500);
      })
      .catch(err => {
        console.error("Could not copy link", err);
        alert(`Mã phòng của bạn: ${groupId}`);
      });
  };

  // Actions: Update Group Name
  const handleUpdateGroupName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroupName.trim()) return;

    setSubmittingGroupName(true);
    setGroupNameError(null);
    try {
      const groupRef = doc(db, 'groups', groupId);
      await updateDoc(groupRef, {
        name: editingGroupName.trim()
      });
      setIsEditingGroupName(false);
    } catch (err) {
      console.error("Error updating group name:", err);
      setGroupNameError("Lỗi khi đổi tên phòng. Vui lòng thử lại.");
    } finally {
      setSubmittingGroupName(false);
    }
  };

  // Actions: Reset / Settle all active expenses
  const handleResetAllExpenses = async () => {
    if (activeExpenses.length === 0) {
      setShowResetConfirmation(false);
      return;
    }
    setSubmittingReset(true);
    try {
      const batch = writeBatch(db);
      const settledAtStr = new Date().toISOString();
      activeExpenses.forEach((e) => {
        batch.update(doc(db, 'expenses', e.id), {
          isSettled: true,
          settledAt: settledAtStr
        });
      });
      await batch.commit();
      setShowResetConfirmation(false);
    } catch (err) {
      console.error("Error settling room expenses:", err);
      alert("Lỗi khi tất toán chi tiêu. Vui lòng thử lại.");
    } finally {
      setSubmittingReset(false);
    }
  };

  // Toggle single member in split list
  const toggleSplitMember = (memberId: string) => {
    if (expenseSplitWith.includes(memberId)) {
      setExpenseSplitWith(prev => prev.filter(id => id !== memberId));
    } else {
      setExpenseSplitWith(prev => [...prev, memberId]);
      setExpenseSplitWeights(prev => ({
        ...prev,
        [memberId]: 1.0
      }));
    }
  };

  // Toggle select/deselect all members for splitting
  const toggleSelectAllSplits = () => {
    if (expenseSplitWith.length === activeMembers.length) {
      setExpenseSplitWith([]);
    } else {
      setExpenseSplitWith(activeMembers.map(m => m.id));
      const defaultWeights: Record<string, number> = {};
      activeMembers.forEach(m => {
        defaultWeights[m.id] = 1.0;
      });
      setExpenseSplitWeights(defaultWeights);
    }
  };

  // Format written text VND helper (e.g. 150000 -> "Một trăm năm mươi nghìn")
  const getVNDSpelledHint = (valStr: string) => {
    const num = parseInt(valStr.replace(/[^0-9]/g, ''), 10);
    if (isNaN(num) || num <= 0) return '';
    return formatVND(num);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans" id="app_root">
      {/* Edit Expense Modal */}
      <AnimatePresence>
        {editingExpense && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl p-5 sm:p-6 max-w-lg w-full shadow-xl border border-slate-100 my-8 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                    <Pencil className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Chỉnh sửa khoản chi</h3>
                    <p className="text-slate-400 text-xs">Cập nhật lại thông tin khoản chi nếu bị nhập sai</p>
                  </div>
                </div>
                <button
                  onClick={() => setEditingExpense(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEditExpense} className="space-y-4 text-xs">
                {/* Tên khoản chi & Số tiền */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider mb-1">
                      Tên khoản chi
                    </label>
                    <input
                      type="text"
                      required
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="VD: Mua rau củ, Thịt lợn..."
                      className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-slate-800 transition-all font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider mb-1">
                      Số tiền (VNĐ)
                    </label>
                    <input
                      type="text"
                      required
                      value={editAmount}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9]/g, '');
                        setEditAmount(val ? parseInt(val, 10).toLocaleString('vi-VN') : '');
                      }}
                      placeholder="VD: 150.000"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-slate-800 transition-all font-bold font-mono"
                    />
                    {getVNDSpelledHint(editAmount) && (
                      <p className="text-[10px] text-emerald-600 mt-1 font-medium italic">
                        = {getVNDSpelledHint(editAmount)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Ngày chi & Người trả tiền */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider mb-1">
                      Ngày chi tiêu
                    </label>
                    <input
                      type="date"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-slate-800 transition-all font-medium"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider mb-1">
                      Người trả tiền
                    </label>
                    <select
                      value={editPayerId}
                      onChange={(e) => setEditPayerId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs text-slate-800 transition-all font-medium"
                    >
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Chia tiền & Tỷ lệ suất ăn */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="block font-bold text-slate-700 uppercase text-[10px] tracking-wider">
                      Chia tiền cho ai ({editSplitWith.length} người)
                    </label>
                    <button
                      type="button"
                      onClick={toggleEditAllSplitMembers}
                      className="text-emerald-600 hover:text-emerald-700 font-bold text-[10px] cursor-pointer"
                    >
                      {editSplitWith.length === members.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {members.map(member => {
                      const isSelected = editSplitWith.includes(member.id);
                      const currentWeight = editSplitWeights[member.id] !== undefined ? editSplitWeights[member.id] : 1.0;
                      return (
                        <div
                          key={member.id}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-xl border text-xs font-medium transition-all gap-2 ${
                            isSelected 
                              ? 'bg-white border-emerald-500 shadow-xs ring-1 ring-emerald-500/10' 
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleEditSplitMember(member.id)}
                            className="flex items-center gap-2 flex-grow text-left cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-300 shrink-0" />
                            )}
                            <span className={`font-bold ${isSelected ? 'text-slate-800' : 'text-slate-400 line-through decoration-slate-300'}`}>
                              {member.name}
                            </span>
                          </button>

                          {isSelected && (
                            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 self-end sm:self-auto shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditSplitWeights(prev => ({ ...prev, [member.id]: 1.0 }))}
                                className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${
                                  currentWeight === 1.0 
                                    ? 'bg-white text-emerald-700 shadow-xs' 
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                1 Suất (Cả ngày)
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditSplitWeights(prev => ({ ...prev, [member.id]: 0.5 }))}
                                className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-all cursor-pointer ${
                                  currentWeight === 0.5 
                                    ? 'bg-white text-amber-600 shadow-xs' 
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                0.5 Suất (1 Buổi)
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingExpense(null)}
                    className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-bold transition-all cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingEdit}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-300 text-white font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm shadow-emerald-100"
                  >
                    {submittingEdit ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang lưu...</span>
                      </>
                    ) : (
                      <span>Lưu thay đổi</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Leave Group Confirmation Modal */}
      <AnimatePresence>
        {showLeaveConfirmation && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl border border-slate-100"
            >
              <div className="flex items-start gap-3">
                <div className="p-3 bg-red-50 text-red-600 rounded-xl">
                  <LogOut className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Xác nhận rời phòng trọ?</h3>
                  <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">
                    Bạn muốn thoát ra khỏi phòng trọ này? Bạn có thể tham gia lại bằng Mã phòng và Mật khẩu bất cứ lúc nào.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 mt-6 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLeaveConfirmation(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={confirmLeaveGroup}
                  className="px-4 py-2 text-white bg-red-600 hover:bg-red-500 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm shadow-red-100"
                >
                  Xác nhận rời phòng
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Settle & Reset Confirmation Modal */}
      <AnimatePresence>
        {showResetConfirmation && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl border border-slate-100"
            >
              <div className="flex items-start gap-3">
                <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                  <RefreshCw className="w-6 h-6 animate-spin" style={{ animationDuration: '3s' }} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Xác nhận tất toán & lưu trữ?</h3>
                  <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">
                    Hành động này sẽ đánh dấu <strong className="text-emerald-600">đã tất toán cho toàn bộ {activeExpenses.length} khoản chi tiêu hiện tại</strong> trong phòng để đưa số dư của mọi người về 0.
                  </p>
                  <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                    Lịch sử các khoản chi tiêu này vẫn được lưu lại để xem lại bất cứ lúc nào, và danh sách thành viên phòng vẫn giữ nguyên.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 mt-6 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submittingReset}
                  onClick={() => setShowResetConfirmation(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={submittingReset}
                  onClick={handleResetAllExpenses}
                  className="px-4 py-2 text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-sm shadow-emerald-100 flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submittingReset ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Xác nhận Reset</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Top Professional Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs" id="app_header">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shadow-md shadow-emerald-100">
              <TrendingUp className="w-5.5 h-5.5" />
            </div>
            <div>
              <h1 className="text-lg font-bold font-display tracking-tight text-slate-900 flex items-center gap-1.5">
                Chia Tiền Phòng Trọ
                <span className="hidden sm:inline-block text-xs bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-semibold border border-emerald-100">
                  Cloud Live
                </span>
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">Đi chợ, mua sắm đồ dùng chung, chia tiền minh bạch</p>
            </div>
          </div>

          {group && (
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="bg-slate-100 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 border border-slate-200 flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping"></span>
                <span>{group.name}</span>
              </div>
              <button
                onClick={handleLeaveGroup}
                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                title="Rời khỏi phòng trọ này"
                id="btn_leave_group"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-grow max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col justify-start">
        <AnimatePresence mode="wait">
          
          {/* LOBBY / SETUP SCREEN: User is not in any group */}
          {!groupId && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="max-w-4xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch my-auto py-4"
              id="lobby_screen"
            >
              {/* Introduction & Quick Demo Area */}
              <div className="bg-gradient-to-br from-emerald-950 to-slate-900 text-white p-6 sm:p-8 rounded-3xl flex flex-col justify-between shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl"></div>
                
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-emerald-400 bg-emerald-400/10 px-3 py-1 rounded-full border border-emerald-400/20">
                    Ứng dụng phòng trọ
                  </span>
                  <h2 className="text-2xl sm:text-3.5xl font-extrabold font-display leading-tight mt-4 text-slate-50">
                    Chia Tiền Nhóm Trọ <br/>
                    Dễ Dàng & Sòng Phẳng
                  </h2>
                  <p className="text-slate-300 text-sm mt-3.5 leading-relaxed">
                    Hàng ngày phòng trọ của bạn có nhiều khoản mua sắm? Mọi người tự ứng tiền đi chợ, mua bình ga, đóng tiền điện nước? 
                    Ứng dụng này giúp mọi người ghi lại các khoản đã chi tiêu, tự động tính trung bình và gợi ý chính xác ai cần trả thêm tiền cho ai.
                  </p>

                  <div className="mt-6 space-y-3.5">
                    <div className="flex items-start gap-3">
                      <div className="bg-emerald-500/20 text-emerald-400 p-1.5 rounded-lg mt-0.5">
                        <Check className="w-4 h-4" />
                      </div>
                      <p className="text-slate-300 text-sm"><strong>Hoạt động đồng thời:</strong> Mọi thành viên cùng nhập chi tiêu trên điện thoại riêng của mình.</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="bg-emerald-500/20 text-emerald-400 p-1.5 rounded-lg mt-0.5">
                        <Check className="w-4 h-4" />
                      </div>
                      <p className="text-slate-300 text-sm"><strong>Thuật toán tối ưu:</strong> Tự động tính toán số lần chuyển khoản ít nhất, không cần chia tay phức tạp.</p>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="bg-emerald-500/20 text-emerald-400 p-1.5 rounded-lg mt-0.5">
                        <Check className="w-4 h-4" />
                      </div>
                      <p className="text-slate-300 text-sm"><strong>Lưu trữ đám mây (Firestore):</strong> Không lo mất dữ liệu khi đổi trình duyệt hay xóa cache.</p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-800 flex flex-col gap-3.5">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Trải nghiệm ngay</h4>
                    <p className="text-xs text-slate-400">Xem thử các tính năng với dữ liệu mẫu chỉ với một chạm</p>
                  </div>
                  <button
                    onClick={handleLoadDemo}
                    disabled={loading}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-5 rounded-2xl flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-emerald-950/40 disabled:opacity-50 cursor-pointer"
                    id="btn_demo_room"
                  >
                    <Sparkles className="w-5 h-5" />
                    <span>Chạy thử phòng mẫu (Demo)</span>
                  </button>
                </div>
              </div>

              {/* Login / Signup Forms */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-col justify-between shadow-md">
                <div>
                  <h3 className="text-xl font-bold font-display text-slate-900">Vào Phòng Trọ Của Bạn</h3>
                  <p className="text-slate-500 text-xs mt-1">Đăng nhập vào phòng trọ đã có hoặc lập phòng mới cho cả nhóm</p>

                  {authError && (
                    <div className="bg-red-50 text-red-700 px-4 py-3 rounded-xl border border-red-200 mt-4 text-xs font-medium flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{authError}</span>
                    </div>
                  )}

                  {/* Tab switch inside lobby */}
                  <div className="flex gap-1.5 p-1 bg-slate-100 rounded-xl mt-5">
                    <button
                      onClick={() => { setLobbyTab('join'); setNewGroupName(''); setNewGroupPasscode(''); setAuthError(''); }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${lobbyTab === 'join' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'}`}
                      id="tab_lobby_join"
                    >
                      Vào phòng đã có
                    </button>
                    <button
                      onClick={() => { setLobbyTab('create'); setNewGroupName('Phòng '); setNewGroupPasscode('123456'); setAuthError(''); }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${lobbyTab === 'create' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'}`}
                      id="tab_lobby_create"
                    >
                      Tạo phòng mới
                    </button>
                  </div>

                  {/* Form 1: JOIN GROUP */}
                  {lobbyTab === 'join' ? (
                    <form onSubmit={handleJoinGroup} className="space-y-4 mt-5" id="form_join_group">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Mã Phòng Trọ (ID)</label>
                        <input
                          type="text"
                          placeholder="Nhập mã ví dụ: room_abc123"
                          value={joinGroupId}
                          onChange={(e) => setJoinGroupId(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all font-mono"
                          required
                        />
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-1.5">
                          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">Mật Khẩu Phòng</label>
                          <button
                            type="button"
                            onClick={() => setShowPasscode(!showPasscode)}
                            className="text-xs text-slate-500 hover:text-emerald-600 flex items-center gap-1 cursor-pointer"
                          >
                            {showPasscode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span>{showPasscode ? "Ẩn" : "Hiện"}</span>
                          </button>
                        </div>
                        <input
                          type={showPasscode ? "text" : "password"}
                          placeholder="Mật khẩu truy cập"
                          value={joinPasscode}
                          onChange={(e) => setJoinPasscode(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-slate-900 hover:bg-slate-800 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 mt-2"
                        id="btn_submit_join"
                      >
                        {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                        <span>Vào phòng trọ</span>
                      </button>
                    </form>
                  ) : (
                    /* Form 2: CREATE GROUP */
                    <form onSubmit={handleCreateGroup} className="space-y-4 mt-5" id="form_create_group">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Tên Phòng Trọ</label>
                        <input
                          type="text"
                          placeholder="Ví dụ: Phòng 401 - Nguyễn Trãi"
                          value={newGroupName}
                          onChange={(e) => setNewGroupName(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all font-medium"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                          <span>Mã Phòng Trọ (Tự Chọn - Dễ Nhớ)</span>
                          <span className="text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100 font-normal normal-case">Tùy chọn</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Ví dụ: phong302, phongtrovui, tuananh"
                          value={newCustomGroupId}
                          onChange={(e) => setNewCustomGroupId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all font-mono"
                        />
                        <p className="text-[10px] text-slate-400 mt-1">
                          Chỉ dùng chữ cái viết liền không dấu, số, hoặc gạch dưới (ví dụ: <code className="font-mono bg-slate-100 px-1 rounded">phong302</code>). Để trống hệ thống sẽ tự sinh mã ngẫu nhiên.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Mật Khẩu Bảo Mật</label>
                        <input
                          type="text"
                          placeholder="Nhập mật khẩu để các bạn cùng phòng đăng nhập"
                          value={newGroupPasscode}
                          onChange={(e) => setNewGroupPasscode(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all"
                          required
                        />
                        <p className="text-[11px] text-slate-400 mt-1">Roommates cần nhập đúng mật khẩu này để kết nối chung.</p>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 mt-2"
                        id="btn_submit_create"
                      >
                        {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
                        <span>Khởi tạo phòng mới</span>
                      </button>
                    </form>
                  )}
                </div>

                <div className="mt-6 pt-5 border-t border-slate-100 text-center">
                  <p className="text-[11px] text-slate-400">
                    Sử dụng công nghệ lưu trữ thời gian thực Cloud Firestore. 
                    Mọi người dùng chung phòng sẽ tự động đồng bộ hóa.
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* ACTIVE APPLICATION ROOM: User is inside a group */}
          {groupId && group && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" id="active_app_container">
              
              {/* LEFT SIDEBAR OR SUMMARY PANELS (Responsive Layout) */}
              <div className="lg:col-span-4 space-y-6">
                
                {/* Group Details & Share Button */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                    Phòng trọ hoạt động
                  </span>
                  {isEditingGroupName ? (
                    <form onSubmit={handleUpdateGroupName} className="mt-2.5 space-y-2">
                      <input
                        type="text"
                        value={editingGroupName}
                        onChange={(e) => setEditingGroupName(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 transition-all"
                        maxLength={40}
                        required
                        autoFocus
                      />
                      {groupNameError && (
                        <p className="text-[10px] text-red-600 font-medium">{groupNameError}</p>
                      )}
                      <div className="flex items-center gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingGroupName(false);
                            setGroupNameError(null);
                          }}
                          className="px-2.5 py-1 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="submit"
                          disabled={submittingGroupName}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
                        >
                          {submittingGroupName ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                          <span>Lưu</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2 mt-2.5 group/name">
                      <h3 className="text-xl font-bold font-display text-slate-900 break-words leading-tight flex-grow">{group.name}</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroupName(group.name);
                          setIsEditingGroupName(true);
                          setGroupNameError(null);
                        }}
                        className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all cursor-pointer shrink-0"
                        title="Đổi tên phòng trọ"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <p className="text-xs text-slate-400 mt-1">Mật khẩu phòng: <strong className="text-slate-600 font-mono font-bold">{group.passcode}</strong></p>
                  
                  <div className="mt-4 bg-slate-50 p-3.5 rounded-xl border border-slate-100 flex flex-col gap-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500">Mã phòng:</span>
                      <span className="font-mono font-bold text-slate-800 text-[11px] select-all bg-white px-2 py-0.5 rounded border border-slate-200">{groupId}</span>
                    </div>
                    <button
                      onClick={handleCopyShareLink}
                      className="w-full mt-2.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-slate-200 text-slate-700 font-semibold py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                      id="btn_copy_link"
                    >
                      {copyFeedback ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span className="text-emerald-700">Đã sao chép link phòng!</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-4 h-4" />
                          <span>Sao chép liên kết chia sẻ</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Financial Dashboard Stats Widget */}
                <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-5 shadow-sm space-y-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Tổng quan thu chi</h4>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400">Tổng chi cả phòng</span>
                      <div className="text-base sm:text-lg font-bold font-mono text-emerald-400">
                        {formatVND(totalRoomExpense)}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400">Bình quân / người</span>
                      <div className="text-base sm:text-lg font-bold font-mono text-cyan-400">
                        {formatVND(averageExpense)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3.5 border-t border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Tổng số thành viên:</span>
                    <span className="font-bold bg-slate-800 text-slate-200 px-2.5 py-1 rounded-full">{activeMembers.length} người</span>
                  </div>
                </div>

                {/* Tab Navigation for Tablets/Mobiles */}
                <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex lg:flex-col gap-1 shadow-xs overflow-x-auto">
                  <button
                    onClick={() => setCurrentTab('reports')}
                    className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${currentTab === 'reports' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                    id="tab_reports"
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>Chia Tiền & Báo Cáo</span>
                  </button>
                  <button
                    onClick={() => setCurrentTab('add-expense')}
                    className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${currentTab === 'add-expense' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                    id="tab_add_expense"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nhập Khoản Chi</span>
                  </button>
                  <button
                    onClick={() => setCurrentTab('history')}
                    className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${currentTab === 'history' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                    id="tab_history"
                  >
                    <History className="w-4 h-4" />
                    <span>Lịch Sử ({expenses.length})</span>
                  </button>
                  <button
                    onClick={() => setCurrentTab('members')}
                    className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${currentTab === 'members' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                    id="tab_members"
                  >
                    <Users className="w-4 h-4" />
                    <span>Thành Viên ({activeMembers.length})</span>
                  </button>
                </div>

              </div>

              {/* RIGHT MAIN WORKSPACE PANELS */}
              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-6 min-h-[500px]">
                <AnimatePresence mode="wait">
                  
                  {/* TAB 1: REPORTS & DEBT SETTLEMENT */}
                  {currentTab === 'reports' && (
                    <motion.div
                      key="tab_reports_view"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-6"
                      id="reports_pane"
                    >
                      <div className="border-b border-slate-100 pb-4">
                        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                          <TrendingUp className="text-emerald-600 w-5 h-5" />
                          <span>Chi Tiết Chia Đều & Settle</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">Danh sách cán cân thu chi và hướng dẫn chuyển khoản để thanh toán hết công nợ</p>
                      </div>

                      {members.length === 0 ? (
                        <div className="bg-amber-50 text-amber-800 p-4 rounded-xl border border-amber-200 text-xs text-center">
                          Phòng trọ chưa có thành viên nào. Vui lòng chuyển sang Tab <strong>Thành viên</strong> để thêm người vào phòng.
                        </div>
                      ) : (
                        <div className="space-y-6">
                          
                          {/* Members Balance Bars Widget */}
                          <div className="space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Cán cân mỗi người</h4>
                            
                            <div className="space-y-3">
                              {balances.map(b => {
                                const isPositive = b.netBalance > 0.1;
                                const isNegative = b.netBalance < -0.1;
                                
                                // Calculate percentage for visual bar
                                // Find maximum absolute balance in group to scale bars correctly
                                const maxAbsBal = Math.max(...balances.map(x => Math.abs(x.netBalance)), 1000);
                                const barPercent = Math.min((Math.abs(b.netBalance) / maxAbsBal) * 100, 100);

                                return (
                                  <div key={b.memberId} className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-2">
                                    <div className="flex justify-between items-center text-xs">
                                      <span className="font-bold text-slate-800">{b.memberName}</span>
                                      <div className="text-right">
                                        <span className="text-slate-400 text-[10px] mr-1.5">(Đã chi: {formatVND(b.totalPaid)})</span>
                                        {isPositive && (
                                          <span className="text-green-600 font-bold font-mono">+{formatVND(b.netBalance)}</span>
                                        )}
                                        {isNegative && (
                                          <span className="text-red-500 font-bold font-mono">-{formatVND(Math.abs(b.netBalance))}</span>
                                        )}
                                        {!isPositive && !isNegative && (
                                          <span className="text-slate-400 font-semibold">Đã xong</span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Small visual bar */}
                                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                      {isPositive && (
                                        <div 
                                          className="bg-green-500 h-full rounded-full"
                                          style={{ width: `${barPercent}%` }}
                                        ></div>
                                      )}
                                      {isNegative && (
                                        <div 
                                          className="bg-red-400 h-full rounded-full"
                                          style={{ width: `${barPercent}%` }}
                                        ></div>
                                      )}
                                      {!isPositive && !isNegative && (
                                        <div className="bg-slate-300 h-full w-full"></div>
                                      )}
                                    </div>

                                    <div className="flex justify-between text-[10px] text-slate-400">
                                      <span>Nghĩa vụ đóng: {formatVND(b.fairShare)}</span>
                                      <span>
                                        {isPositive && "Được nhận lại"}
                                        {isNegative && "Cần đóng thêm"}
                                        {!isPositive && !isNegative && "Hoàn thành"}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* OPTIMAL TRANSFER INSTRUCTIONS WIDGET */}
                          <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 sm:p-5 space-y-4">
                            <div className="flex items-center gap-2">
                              <Sparkles className="text-emerald-600 w-5 h-5 shrink-0" />
                              <h4 className="text-sm font-extrabold text-slate-900 font-display">Gợi ý chuyển khoản tối ưu nhất</h4>
                            </div>
                            
                            <p className="text-xs text-slate-600 leading-relaxed">
                              Dựa vào toàn bộ lịch sử chi tiêu, hệ thống tự động bù trừ công nợ chéo. Roommates chỉ cần chuyển tiền đúng theo danh sách bên dưới để tất toán sòng phẳng:
                            </p>

                            {transfers.length === 0 ? (
                              <div className="bg-white p-4 rounded-xl text-center text-xs font-medium text-slate-500 border border-emerald-100">
                                🎉 Tuyệt vời! Hiện tại cả phòng đã hoàn toàn sòng phẳng, không ai nợ ai.
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                {transfers.map((t, idx) => (
                                  <div 
                                    key={idx} 
                                    className="bg-white p-3 rounded-xl border border-emerald-100 flex items-center justify-between shadow-xs text-xs"
                                  >
                                    <div className="flex items-center gap-2.5 flex-wrap">
                                      <span className="font-bold text-red-600 bg-red-50 px-2.5 py-1 rounded-lg border border-red-100">
                                        {t.fromName}
                                      </span>
                                      <ArrowRight className="w-4 h-4 text-slate-400" />
                                      <span className="font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded-lg border border-green-100">
                                        {t.toName}
                                      </span>
                                    </div>
                                    <div className="text-right font-bold font-mono text-slate-900 text-sm">
                                      {formatVND(t.amount)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {transfers.length > 0 && (
                              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 bg-white/50 p-2.5 rounded-lg">
                                <Info className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Lưu ý: Roommates có thể tự chụp màn hình này gửi vào nhóm Zalo/Messenger của phòng để mọi người chuyển khoản.</span>
                              </div>
                            )}
                          </div>

                          {/* RESET/SETTLE ACTIONS BUTTON */}
                          {activeExpenses.length > 0 && (
                            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                              <div className="flex items-start gap-3">
                                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl shrink-0">
                                  <CheckSquare className="w-5 h-5" />
                                </div>
                                <div>
                                  <h4 className="text-sm font-bold text-slate-900">Xác nhận chuyển tiền xong?</h4>
                                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Khi mọi người trong phòng đã hoàn thành việc chuyển tiền theo gợi ý phía trên, bạn có thể tất toán các khoản này để bắt đầu chu kỳ tính toán mới với số dư ban đầu bằng 0. Lịch sử chi tiêu cũ vẫn được giữ lại để tra cứu.
                                  </p>
                                </div>
                              </div>
                              <div className="flex justify-end pt-2">
                                <button
                                  type="button"
                                  onClick={() => setShowResetConfirmation(true)}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-3.5 rounded-xl text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-sm shadow-emerald-100"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Tất toán & Lưu trữ lịch sử</span>
                                </button>
                              </div>
                            </div>
                          )}

                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* TAB 2: ADD EXPENSE FORM */}
                  {currentTab === 'add-expense' && (
                    <motion.div
                      key="tab_add_expense_view"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-6"
                      id="add_expense_pane"
                    >
                      <div className="border-b border-slate-100 pb-4">
                        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                          <Receipt className="text-emerald-600 w-5 h-5" />
                          <span>Ghi Nhận Khoản Chi Mới</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">Ghi lại số tiền bạn vừa mua sắm chung để chia đều cho phòng</p>
                      </div>

                      {members.length === 0 ? (
                        <div className="bg-amber-50 text-amber-800 p-4 rounded-xl border border-amber-200 text-xs text-center">
                          Vui lòng thêm ít nhất một thành viên ở Tab <strong>Thành viên</strong> trước khi nhập chi tiêu.
                        </div>
                      ) : (
                        <form onSubmit={handleAddExpense} className="space-y-4">
                          
                          {/* Description */}
                          <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Nội dung chi tiêu</label>
                            <input
                              type="text"
                              placeholder="Ví dụ: Đi chợ mua rau thịt, Mua nước xả vải, Đóng tiền mạng..."
                              value={expenseDesc}
                              onChange={(e) => setExpenseDesc(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all font-medium"
                              required
                            />
                          </div>

                          {/* Amount */}
                          <div>
                            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Số tiền chi ra (VND)</label>
                            <div className="relative rounded-xl">
                              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                <DollarSign className="w-4 h-4" />
                              </div>
                              <input
                                type="text"
                                placeholder="Nhập số tiền ví dụ: 150000"
                                value={expenseAmount}
                                onChange={(e) => {
                                  // Strip non-digits and set
                                  const rawVal = e.target.value.replace(/[^0-9]/g, '');
                                  setExpenseAmount(rawVal);
                                }}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl pl-9 pr-3.5 py-2.5 text-sm text-slate-800 font-mono font-bold tracking-wide transition-all"
                                required
                              />
                            </div>
                            
                            {/* Real-time VND verbal spell format hint to prevent zeros typo */}
                            {expenseAmount && (
                              <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Bằng chữ: {getVNDSpelledHint(expenseAmount)}</span>
                              </p>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Date of expense */}
                            <div>
                              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Ngày chi</label>
                              <div className="relative rounded-xl">
                                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                                  <Calendar className="w-4 h-4" />
                                </div>
                                <input
                                  type="date"
                                  value={expenseDate}
                                  onChange={(e) => setExpenseDate(e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl pl-9 pr-3.5 py-2.5 text-sm text-slate-800 transition-all font-mono"
                                  required
                                />
                              </div>
                            </div>

                            {/* Who paid */}
                            <div>
                              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Người trả tiền</label>
                              <select
                                value={expensePayerId}
                                onChange={(e) => setExpensePayerId(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all font-medium"
                                required
                              >
                                {activeMembers.map(member => (
                                  <option key={member.id} value={member.id}>
                                    {member.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Who splits this expense? */}
                          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 space-y-3">
                            <div className="flex justify-between items-center">
                              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                                Chia tiền cho ai & Tỷ lệ suất ăn ({expenseSplitWith.length} người)
                              </label>
                              <button
                                type="button"
                                onClick={toggleSelectAllSplits}
                                className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                {expenseSplitWith.length === activeMembers.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
                              </button>
                            </div>

                            <p className="text-[11px] text-slate-400">
                              Chọn thành viên tham gia bữa ăn. Đối với người chỉ ăn 1 buổi (hoặc nửa ngày), bạn có thể chuyển sang chế độ <strong>0.5 Suất</strong> để chia đúng một nửa tiền.
                            </p>

                            <div className="space-y-2 pt-1.5">
                              {activeMembers.map(member => {
                                const isSelected = expenseSplitWith.includes(member.id);
                                const currentWeight = expenseSplitWeights[member.id] !== undefined ? expenseSplitWeights[member.id] : 1.0;
                                return (
                                  <div
                                    key={member.id}
                                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border text-xs font-medium transition-all gap-2 ${
                                      isSelected 
                                        ? 'bg-white border-emerald-500 shadow-xs ring-1 ring-emerald-500/10' 
                                        : 'bg-slate-50/50 border-slate-200 text-slate-400'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => toggleSplitMember(member.id)}
                                      className="flex items-center gap-2.5 flex-grow text-left cursor-pointer"
                                    >
                                      {isSelected ? (
                                        <CheckSquare className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                                      ) : (
                                        <Square className="w-4.5 h-4.5 text-slate-300 shrink-0" />
                                      )}
                                      <span className={`font-bold text-sm ${isSelected ? 'text-slate-800' : 'text-slate-400 line-through decoration-slate-300'}`}>
                                        {member.name}
                                      </span>
                                    </button>

                                    {isSelected && (
                                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 self-end sm:self-auto shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => setExpenseSplitWeights(prev => ({ ...prev, [member.id]: 1.0 }))}
                                          className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase transition-all cursor-pointer ${
                                            currentWeight === 1.0 
                                              ? 'bg-white text-emerald-700 shadow-xs' 
                                              : 'text-slate-500 hover:text-slate-700'
                                          }`}
                                        >
                                          1 Suất (Cả ngày)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setExpenseSplitWeights(prev => ({ ...prev, [member.id]: 0.5 }))}
                                          className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase transition-all cursor-pointer ${
                                            currentWeight === 0.5 
                                              ? 'bg-white text-amber-600 shadow-xs' 
                                              : 'text-slate-500 hover:text-slate-700'
                                          }`}
                                        >
                                          0.5 Suất (1 Buổi)
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Submit button */}
                          <button
                            type="submit"
                            disabled={submittingExpense}
                            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-100 disabled:opacity-50 cursor-pointer mt-2"
                            id="btn_submit_expense"
                          >
                            {submittingExpense ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                            <span>Ghi nhận chi tiêu</span>
                          </button>

                        </form>
                      )}
                    </motion.div>
                  )}

                  {/* TAB 3: EXPENSE HISTORY */}
                  {currentTab === 'history' && (
                    <motion.div
                      key="tab_history_view"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-4"
                      id="history_pane"
                    >
                      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                            <History className="text-emerald-600 w-5 h-5" />
                            <span>Lịch Sử Khoản Chi ({expenses.length})</span>
                          </h3>
                          <p className="text-xs text-slate-500 mt-1">Toàn bộ các khoản tiền đã ghi nhận, sắp xếp mới nhất lên đầu</p>
                        </div>
                      </div>

                      {expenses.length === 0 ? (
                        <div className="text-center py-12 bg-slate-50 rounded-xl border border-slate-100 text-slate-400 space-y-2">
                          <Receipt className="w-12 h-12 mx-auto text-slate-300" />
                          <p className="text-xs">Chưa có khoản chi tiêu nào được ghi nhận cho phòng trọ này.</p>
                          <button 
                            onClick={() => setCurrentTab('add-expense')}
                            className="text-xs text-emerald-600 hover:underline font-bold"
                          >
                            Nhập khoản chi đầu tiên ngay
                          </button>
                        </div>
                      ) : (() => {
                        const filteredExpenses = expenses.filter(e => {
                          const matchSearch = e.description.toLowerCase().includes(historySearch.toLowerCase());
                          const matchPayer = historyPayerFilter === 'all' || e.paidById === historyPayerFilter;
                          const matchSplit = historySplitFilter === 'all' || (e.splitWithIds && e.splitWithIds.includes(historySplitFilter));
                          
                          const isSettleFlag = !!e.isSettled;
                          const matchStatus = historyStatusFilter === 'all' 
                            ? true 
                            : historyStatusFilter === 'settled' 
                              ? isSettleFlag 
                              : !isSettleFlag;
                              
                          return matchSearch && matchPayer && matchSplit && matchStatus;
                        });

                        const isFilterActive = Boolean(
                          historySearch.trim() ||
                          historyPayerFilter !== 'all' ||
                          historySplitFilter !== 'all' ||
                          historyStatusFilter !== 'all'
                        );

                        const handleResetFilters = () => {
                          setHistorySearch('');
                          setHistoryPayerFilter('all');
                          setHistorySplitFilter('all');
                          setHistoryStatusFilter('all');
                        };

                        return (
                          <div className="space-y-4">
                            
                            {/* Filter Panel */}
                            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/60 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                  <Filter className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Bộ lọc tìm kiếm</span>
                                </span>
                                {isFilterActive && (
                                  <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1 hover:underline cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                    <span>Xóa bộ lọc</span>
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Tìm kiếm nội dung</label>
                                  <input
                                    type="text"
                                    placeholder="Tìm kiếm khoản chi..."
                                    value={historySearch}
                                    onChange={(e) => setHistorySearch(e.target.value)}
                                    className="w-full bg-white border border-slate-200 focus:border-emerald-500 rounded-lg px-3 py-1.5 text-xs text-slate-800 transition-all"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Người trả tiền</label>
                                  <select
                                    value={historyPayerFilter}
                                    onChange={(e) => setHistoryPayerFilter(e.target.value)}
                                    className="w-full bg-white border border-slate-200 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 transition-all font-medium"
                                  >
                                    <option value="all">Tất cả người trả</option>
                                    {members.map(m => (
                                      <option key={m.id} value={m.id}>
                                        {m.name}{m.isArchived ? ' (Đã rời)' : ''}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Thành viên chia tiền</label>
                                  <select
                                    value={historySplitFilter}
                                    onChange={(e) => setHistorySplitFilter(e.target.value)}
                                    className="w-full bg-white border border-slate-200 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 transition-all font-medium"
                                  >
                                    <option value="all">Tất cả người được chia</option>
                                    {members.map(m => (
                                      <option key={m.id} value={m.id}>
                                        {m.name}{m.isArchived ? ' (Đã rời)' : ''}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Trạng thái tất toán</label>
                                  <select
                                    value={historyStatusFilter}
                                    onChange={(e) => setHistoryStatusFilter(e.target.value as any)}
                                    className="w-full bg-white border border-slate-200 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 transition-all font-medium"
                                  >
                                    <option value="all">Tất cả chi tiêu</option>
                                    <option value="active">Chưa tất toán (Hiện tại)</option>
                                    <option value="settled">Đã tất toán (Lịch sử)</option>
                                  </select>
                                </div>
                              </div>

                              <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1">
                                <span>
                                  Hiển thị <strong className="text-slate-800 font-bold">{filteredExpenses.length}</strong> / {expenses.length} khoản chi
                                </span>
                                {isFilterActive && (
                                  <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                                    Đang lọc kết quả
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* History List */}
                            {filteredExpenses.length === 0 ? (
                              <div className="text-center py-10 bg-slate-50 rounded-xl border border-slate-100 text-slate-400 space-y-2">
                                <Filter className="w-8 h-8 mx-auto text-slate-300" />
                                <p className="text-xs font-semibold text-slate-600">Không tìm thấy khoản chi nào phù hợp với bộ lọc.</p>
                                <button 
                                  type="button"
                                  onClick={handleResetFilters}
                                  className="text-xs text-emerald-600 hover:underline font-bold cursor-pointer"
                                >
                                  Xóa bộ lọc để xem lại tất cả ({expenses.length} khoản chi)
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                {filteredExpenses.map(e => {
                                  const isConfirmingDelete = deleteConfirmation === e.id;
                                  return (
                                    <div 
                                      key={e.id} 
                                      className={`p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs transition-all ${
                                        e.isSettled 
                                          ? 'bg-slate-50/70 border border-slate-200/50 opacity-80' 
                                          : 'bg-white border border-slate-100 hover:border-slate-200'
                                      }`}
                                    >
                                      <div className="space-y-1 flex-grow">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <h4 className="font-bold text-slate-800 text-sm leading-snug">{e.description}</h4>
                                          <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded font-medium font-mono shrink-0">
                                            {e.date}
                                          </span>
                                          {e.isSettled ? (
                                            <span className="text-[9px] bg-slate-200 text-slate-600 border border-slate-300 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0">
                                              Đã tất toán
                                            </span>
                                          ) : (
                                            <span className="text-[9px] bg-emerald-50 text-emerald-700 border border-emerald-100 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shrink-0">
                                              Chưa tất toán
                                            </span>
                                          )}
                                        </div>
                                        
                                        <div className="flex flex-col gap-1.5">
                                          <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                                            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                              {e.paidByName} trả
                                            </span>
                                            <span>•</span>
                                            <span className="text-[11px]">
                                              Chia cho: <strong className="text-slate-600">{e.splitWithIds.length} người</strong> ({
                                                e.splitWithIds.length === members.length ? "cả phòng" : "một số người"
                                              })
                                            </span>
                                          </div>
                                          {/* Chi tiết người được chia */}
                                          <div className="text-[11px] text-slate-400 leading-relaxed">
                                            <span className="font-semibold text-slate-500">Thành viên chia:</span>{" "}
                                            {e.splitWithIds
                                              .map(id => {
                                                const mName = members.find(m => m.id === id)?.name;
                                                if (!mName) return null;
                                                const weight = e.splitWeights?.[id];
                                                if (weight !== undefined && weight !== 1.0) {
                                                  return `${mName} (50% Suất)`;
                                                }
                                                return mName;
                                              })
                                              .filter(Boolean)
                                              .join(', ') || 'Chưa xác định'}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-2.5 sm:pt-0">
                                        <div className="text-right">
                                          <div className="font-bold font-mono text-slate-900 text-sm">
                                            {formatVND(e.amount)}
                                          </div>
                                          {(() => {
                                            const weights = e.splitWeights || {};
                                            let totalWeight = 0;
                                            e.splitWithIds.forEach(id => {
                                              totalWeight += weights[id] !== undefined ? weights[id] : 1.0;
                                            });
                                            const hasCustomWeights = e.splitWithIds.some(id => weights[id] !== undefined && weights[id] !== 1.0);
                                            
                                            if (hasCustomWeights && totalWeight > 0) {
                                              const baseShare = e.amount / totalWeight;
                                              return (
                                                <div className="text-[10px] text-emerald-600 font-semibold mt-0.5 space-y-0.5 leading-tight">
                                                  <div>Suất cả ngày: {formatVND(Math.round(baseShare))}</div>
                                                  <div>Suất 1 buổi: {formatVND(Math.round(baseShare * 0.5))}</div>
                                                </div>
                                              );
                                            } else {
                                              return (
                                                <span className="text-[10px] text-slate-400">
                                                  ({formatVND(Math.round(e.amount / (e.splitWithIds.length || 1)))}/người)
                                                </span>
                                              );
                                            }
                                          })()}
                                        </div>

                                        <div className="shrink-0 flex items-center gap-1">
                                          {isConfirmingDelete ? (
                                            <div className="flex items-center gap-1">
                                              <button
                                                onClick={() => handleDeleteExpense(e.id)}
                                                className="bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold px-2 py-1 rounded-lg cursor-pointer"
                                              >
                                                Xác nhận xóa
                                              </button>
                                              <button
                                                onClick={() => setDeleteConfirmation(null)}
                                                className="bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold px-2 py-1 rounded-lg cursor-pointer"
                                              >
                                                Hủy
                                              </button>
                                            </div>
                                          ) : (
                                            <>
                                              <button
                                                onClick={() => handleStartEditExpense(e)}
                                                className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all cursor-pointer"
                                                title="Chỉnh sửa khoản chi này"
                                              >
                                                <Pencil className="w-4 h-4" />
                                              </button>
                                              <button
                                                onClick={() => setDeleteConfirmation(e.id)}
                                                className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
                                                title="Xóa khoản chi này"
                                              >
                                                <Trash2 className="w-4 h-4" />
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                          </div>
                        );
                      })()}
                    </motion.div>
                  )}

                  {/* TAB 4: ROOMMATE MEMBERS MANAGEMENT */}
                  {currentTab === 'members' && (
                    <motion.div
                      key="tab_members_view"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="space-y-6"
                      id="members_pane"
                    >
                      <div className="border-b border-slate-100 pb-4">
                        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                          <Users className="text-emerald-600 w-5 h-5" />
                          <span>Quản Lý Thành Viên Phòng</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">Thêm hoặc xóa bớt các bạn cùng phòng trọ để tính toán chia đều</p>
                      </div>

                      {/* Add Member Form */}
                      <form onSubmit={handleAddMember} className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Ví dụ: Hoàng Anh, Chị Thảo, Minh..."
                          value={newMemberName}
                          onChange={(e) => setNewMemberName(e.target.value)}
                          className="flex-grow bg-slate-50 border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 transition-all font-medium"
                          maxLength={30}
                          required
                        />
                        <button
                          type="submit"
                          disabled={submittingMember}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 rounded-xl flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                          id="btn_add_member"
                        >
                          <Plus className="w-4 h-4" />
                          <span className="hidden sm:inline">Thêm bạn trọ</span>
                        </button>
                      </form>

                      {/* Member Error Notification */}
                      {memberError && (
                        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-start gap-2 text-xs">
                          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                          <div className="flex-grow">{memberError}</div>
                          <button
                            type="button"
                            onClick={() => setMemberError(null)}
                            className="text-red-400 hover:text-red-600 font-bold ml-1 text-sm leading-none"
                          >
                            ×
                          </button>
                        </div>
                      )}

                      {/* Members List */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Danh sách thành viên trọ hiện tại ({activeMembers.length})</h4>
                        
                        {activeMembers.length === 0 ? (
                          <div className="text-center py-8 text-slate-400 text-xs bg-slate-50 rounded-xl border border-slate-100">
                            Không có thành viên đang hoạt động nào trong phòng. Vui lòng thêm thành viên để tiếp tục.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {activeMembers.map(member => (
                              <div 
                                key={member.id} 
                                className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 flex items-center justify-between"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold">
                                    {member.name.substring(0, 1).toUpperCase()}
                                  </div>
                                  <div>
                                    <h4 className="font-bold text-slate-800 text-sm">{member.name}</h4>
                                    <p className="text-[10px] text-slate-400">ID: {member.id}</p>
                                  </div>
                                </div>

                                {deleteMemberConfirmation === member.id ? (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMember(member.id)}
                                      className="bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
                                      title="Xóa/Rời phòng nhưng giữ lại lịch sử đóng tiền trước đó"
                                    >
                                      Xác nhận rời
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteMemberConfirmation(null)}
                                      className="bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-bold px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setMemberError(null);
                                      setDeleteMemberConfirmation(member.id);
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all cursor-pointer shrink-0"
                                    title="Xóa/Chuyển trạng thái rời phòng (vẫn lưu lịch sử cũ)"
                                  >
                                    <UserX className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Archived / Left Members List Section */}
                        {archivedMembers.length > 0 && (
                          <div className="space-y-2 pt-5 border-t border-slate-100 mt-6">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                Thành viên đã rời phòng ({archivedMembers.length})
                              </h4>
                              <span className="text-[10px] text-emerald-600 font-medium">Lịch sử chi tiêu cũ vẫn được giữ nguyên</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {archivedMembers.map(member => (
                                <div 
                                  key={member.id} 
                                  className="bg-slate-50/70 border border-slate-200/60 rounded-xl p-3 flex items-center justify-between opacity-80 hover:opacity-100 transition-all"
                                >
                                  <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold">
                                      {member.name.substring(0, 1).toUpperCase()}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-1.5">
                                        <h4 className="font-bold text-slate-700 text-sm">{member.name}</h4>
                                        <span className="text-[9px] bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                                          Đã rời phòng
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-slate-400">Lịch sử đóng tiền được lưu giữ</p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleRestoreMember(member.id)}
                                    className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200/60 transition-all cursor-pointer shrink-0"
                                    title="Khôi phục lại thành viên này vào nhóm phòng"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Khôi phục</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                    </motion.div>
                  )}

                </AnimatePresence>
              </div>

            </div>
          )}

        </AnimatePresence>
      </main>

      {/* Footer copyright */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-12 text-center text-xs text-slate-400" id="app_footer">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2026 Chia Tiền Phòng Trọ - Thiết kế tinh tế cho đời sống sinh hoạt chung</p>
          <p className="mt-1.5 text-[10px] text-slate-300">Được vận hành an toàn trên hệ thống máy chủ Cloud Run & Cloud Firestore</p>
        </div>
      </footer>
    </div>
  );
}
