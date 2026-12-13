'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import { User, Category, StudyMaterial, ApiResponse } from '@/types';
import { api } from '@/lib/api';
import { hashPasswordClient } from '@/lib/crypto';
import {
  ShieldAlert,
  Users,
  BookOpen,
  FolderTree,
  Eye,
  Plus,
  Trash2,
  CheckCircle,
  XCircle,
  Loader2,
  ExternalLink,
  UserPlus,
  UserX,
  Lock,
  Mail,
  X,
  Pencil,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Send,
  Copy,
  Check,
  AlertTriangle,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

function getPaginationItems(current: number, total: number): (number | '...')[] {
  if (total <= 1) return [1];
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  let left = Math.max(2, current - 1);
  let right = Math.min(total - 1, current + 1);

  if (current <= 2) {
    left = 2;
    right = 3;
  } else if (current >= total - 1) {
    left = total - 2;
    right = total - 1;
  }

  const items: (number | '...')[] = [1];

  if (left > 2) {
    items.push('...');
  }

  for (let i = left; i <= right; i++) {
    items.push(i);
  }

  if (right < total - 1) {
    items.push('...');
  }

  items.push(total);

  return items;
}

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<'users' | 'categories' | 'materials'>('users');

  // Stats
  const [stats, setStats] = useState<any>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  // Users Tab Sub-Tabs & Pagination State
  const [userRoleSubTab, setUserRoleSubTab] = useState<'student' | 'teacher' | 'admin'>('student');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [totalUserRecords, setTotalUserRecords] = useState<number>(0);
  const [totalUserPages, setTotalUserPages] = useState<number>(1);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'student' | 'teacher' | 'admin'>('student');
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState<boolean>(true);
  const [autoGeneratePassword, setAutoGeneratePassword] = useState<boolean>(true);
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);
  const [emailFallbackNotice, setEmailFallbackNotice] = useState<{
    userId: string;
    fullName: string;
    email: string;
    error: string | null;
    generatedPassword?: string;
  } | null>(null);
  const [copiedFallbackPwd, setCopiedFallbackPwd] = useState(false);
  const [userError, setUserError] = useState('');
  const [userSuccess, setUserSuccess] = useState('');

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState<'student' | 'teacher' | 'admin'>('student');
  const [editIsActive, setEditIsActive] = useState<boolean>(true);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');

  // Categories Tab
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [loadingCategories, setLoadingCategories] = useState(false);

  // Materials Tab
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Load stats
  const fetchStats = async () => {
    setLoadingStats(true);
    try {
      const res = await api.get<ApiResponse>('/admin/stats');
      if (res.data.success) {
        setStats(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching admin stats:', err);
    } finally {
      setLoadingStats(false);
    }
  };

  // Load users with sub-tab filtering and pagination
  const fetchUsers = async (
    role: 'student' | 'teacher' | 'admin' = userRoleSubTab,
    page: number = currentPage,
    limit: number = pageSize
  ) => {
    setLoadingUsers(true);
    try {
      const res = await api.get<any>(`/admin/users?role=${role}&page=${page}&limit=${limit}`);
      if (res.data.success && res.data.data) {
        setUsers(res.data.data);
        if (res.data.pagination) {
          setTotalUserRecords(res.data.pagination.total ?? res.data.data.length);
          setTotalUserPages(res.data.pagination.totalPages ?? 1);
        }
      }
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setLoadingUsers(false);
    }
  };

  // Load categories
  const fetchCategories = async () => {
    setLoadingCategories(true);
    try {
      const res = await api.get<ApiResponse<Category[]>>('/categories');
      if (res.data.success && res.data.data) {
        setCategories(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching categories:', err);
    } finally {
      setLoadingCategories(false);
    }
  };

  // Load all materials
  const fetchMaterials = async () => {
    setLoadingMaterials(true);
    try {
      const res = await api.get<ApiResponse<StudyMaterial[]>>('/admin/materials');
      if (res.data.success && res.data.data) {
        setMaterials(res.data.data);
      }
    } catch (err) {
      console.error('Error fetching admin materials:', err);
    } finally {
      setLoadingMaterials(false);
    }
  };

  useEffect(() => {
    fetchStats();
    fetchCategories();
    fetchMaterials();
  }, []);

  useEffect(() => {
    if (activeTab === 'users') {
      fetchUsers(userRoleSubTab, currentPage, pageSize);
    }
  }, [activeTab, userRoleSubTab, currentPage, pageSize]);

  // Listen for ESC to close modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingUser) handleCloseEditModal();
        if (showAddUserModal) {
          setShowAddUserModal(false);
          setUserError('');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingUser, showAddUserModal]);

  const handleSubTabChange = (role: 'student' | 'teacher' | 'admin') => {
    setUserRoleSubTab(role);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
  };

  // Edit User Modal Handlers
  const handleOpenEditModal = (u: User) => {
    setEditingUser(u);
    setEditFullName(u.fullName || '');
    setEditRole(u.role || 'student');
    setEditIsActive(u.isActive !== false);
    setEditError('');
  };

  const handleCloseEditModal = () => {
    setEditingUser(null);
    setEditError('');
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const userId = editingUser.id || (editingUser as any)._id;
    if (!userId) return;

    if (!editFullName.trim()) {
      setEditError('Họ và tên không được để trống');
      return;
    }

    setEditLoading(true);
    setEditError('');
    try {
      const res = await api.put<ApiResponse<User>>(`/admin/users/${userId}`, {
        fullName: editFullName.trim(),
        role: editRole,
        isActive: editIsActive,
      });

      if (res.data.success && res.data.data) {
        const updated = res.data.data;
        setUserSuccess(`Cập nhật tài khoản "${updated.fullName}" thành công!`);
        setTimeout(() => setUserSuccess(''), 4000);
        handleCloseEditModal();
        await fetchStats();
        if (updated.role !== userRoleSubTab) {
          await fetchUsers(userRoleSubTab, currentPage, pageSize);
        } else {
          setUsers((prev) =>
            prev.map((item) =>
              (item.id === userId || (item as any)._id === userId) ? { ...item, ...updated } : item
            )
          );
        }
      }
    } catch (err: any) {
      setEditError(err.response?.data?.message || 'Có lỗi xảy ra khi cập nhật tài khoản');
    } finally {
      setEditLoading(false);
    }
  };

  // User Actions
  const handleRoleChange = async (userId: string, newRole: string) => {
    setActionLoading(userId);
    try {
      await api.patch(`/admin/users/${userId}/role`, { role: newRole });
      await fetchUsers(userRoleSubTab, currentPage, pageSize);
      await fetchStats();
    } catch (err) {
      console.error('Failed to change user role:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleUserStatus = async (userId: string) => {
    setActionLoading(userId);
    try {
      await api.patch(`/admin/users/${userId}/status`);
      await fetchUsers(userRoleSubTab, currentPage, pageSize);
    } catch (err) {
      console.error('Failed to toggle user status:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenAddUserModal = () => {
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPassword('');
    setNewUserRole(userRoleSubTab);
    setSendWelcomeEmail(true);
    setAutoGeneratePassword(true);
    setUserError('');
    setShowAddUserModal(true);
  };

  const handleCopyFallbackPassword = async (pwd: string) => {
    try {
      await navigator.clipboard.writeText(pwd);
      setCopiedFallbackPwd(true);
      setTimeout(() => setCopiedFallbackPwd(false), 2500);
    } catch {
      window.prompt('Sao chép mật khẩu khởi tạo tạm thời:', pwd);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    setUserSuccess('');
    setEmailFallbackNotice(null);

    if (!newUserName.trim() || !newUserEmail.trim()) {
      setUserError('Vui lòng điền đầy đủ họ tên và địa chỉ Gmail');
      return;
    }

    const cleanEmail = newUserEmail.toLowerCase().trim();
    if (!cleanEmail.endsWith('@gmail.com')) {
      setUserError('Địa chỉ email bắt buộc phải có định dạng @gmail.com');
      return;
    }

    if (!autoGeneratePassword) {
      if (!newUserPassword) {
        setUserError('Vui lòng nhập mật khẩu khởi tạo hoặc bật chế độ tự động tạo mật khẩu');
        return;
      }
      if (newUserPassword.length < 6) {
        setUserError('Mật khẩu khởi tạo phải có ít nhất 6 ký tự');
        return;
      }
    }

    setActionLoading('create-user');
    try {
      const payload: Record<string, any> = {
        fullName: newUserName.trim(),
        email: cleanEmail,
        role: newUserRole,
        sendEmail: sendWelcomeEmail,
        autoGeneratePassword,
      };

      if (!autoGeneratePassword) {
        // Khi gửi email, gửi mật khẩu khởi tạo qua HTTPS để server vừa băm vừa gửi email.
        // Khi không gửi email, giữ cơ chế băm SHA-256 phía client.
        payload.password = sendWelcomeEmail
          ? newUserPassword
          : await hashPasswordClient(newUserPassword, cleanEmail);
      }

      const res = await api.post<ApiResponse<User>>('/admin/users', payload);

      if (res.data.success) {
        const createdUser = res.data.data;
        const createdId = createdUser?.id || (createdUser as any)?._id || '';
        const delivery = res.data.emailDelivery;
        const generatedPwd = res.data.generatedPassword;

        if (delivery?.attempted && !delivery.sent) {
          setEmailFallbackNotice({
            userId: createdId,
            fullName: newUserName.trim(),
            email: cleanEmail,
            error: delivery.error || 'Không thể kết nối máy chủ email.',
            generatedPassword: generatedPwd,
          });
        } else {
          if (!delivery?.attempted && generatedPwd) {
            setEmailFallbackNotice({
              userId: createdId,
              fullName: newUserName.trim(),
              email: cleanEmail,
              error: null,
              generatedPassword: generatedPwd,
            });
          }
          setUserSuccess(
            res.data.message || `Đã tạo thành công tài khoản cho ${newUserName.trim()} (${cleanEmail})`
          );
          setTimeout(() => setUserSuccess(''), 6000);
        }

        setNewUserName('');
        setNewUserEmail('');
        setNewUserPassword('');
        setSendWelcomeEmail(true);
        setAutoGeneratePassword(true);
        setShowAddUserModal(false);
        setUserError('');
        await fetchStats();
        if (newUserRole === userRoleSubTab) {
          await fetchUsers(userRoleSubTab, currentPage, pageSize);
        } else {
          setUserRoleSubTab(newUserRole);
          setCurrentPage(1);
        }
      } else {
        setUserError(res.data.message || 'Lỗi khi tạo tài khoản');
      }
    } catch (err: any) {
      setUserError(err.response?.data?.message || 'Có lỗi xảy ra khi tạo tài khoản');
    } finally {
      setActionLoading(null);
    }
  };

  const handleResendWelcomeEmail = async (
    userId: string,
    email: string,
    name: string,
    skipConfirm = false
  ) => {
    if (email === 'hailua112003@gmail.com') {
      alert('Không thể đặt lại mật khẩu và gửi lại email cho tài khoản Quản trị viên tối cao.');
      return;
    }

    if (
      !skipConfirm &&
      !window.confirm(
        `Hệ thống sẽ tạo mật khẩu khởi tạo mới cho "${name}" (${email}) và gửi email hướng dẫn đăng nhập.\nMật khẩu hiện tại của người dùng sẽ bị thay thế. Bạn có muốn tiếp tục?`
      )
    ) {
      return;
    }

    setResendingUserId(userId);
    setUserError('');
    setUserSuccess('');
    try {
      const res = await api.post<ApiResponse<User>>(`/admin/users/${userId}/resend-welcome`);
      const delivery = res.data.emailDelivery;
      const generatedPwd = res.data.generatedPassword;

      if (delivery?.sent) {
        setEmailFallbackNotice(null);
        setUserSuccess(
          res.data.message || `Đã gửi lại email hướng dẫn đăng nhập đến ${email}`
        );
        setTimeout(() => setUserSuccess(''), 6000);
      } else {
        setEmailFallbackNotice({
          userId,
          fullName: name,
          email,
          error: delivery?.error || 'Không thể gửi email vào lúc này.',
          generatedPassword: generatedPwd,
        });
      }

      await fetchUsers(userRoleSubTab, currentPage, pageSize);
    } catch (err: any) {
      setUserError(err.response?.data?.message || 'Có lỗi xảy ra khi gửi lại email đăng nhập');
    } finally {
      setResendingUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string, email: string, name: string) => {
    if (email === 'hailua112003@gmail.com') {
      alert('Không thể xóa tài khoản Quản trị viên tối cao của hệ thống!');
      return;
    }
    if (!window.confirm(`Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản "${name}" (${email}) khỏi hệ thống?`)) {
      return;
    }

    setActionLoading(userId);
    try {
      await api.delete(`/admin/users/${userId}`);
      setUserSuccess(`Đã xóa vĩnh viễn tài khoản "${name}".`);
      setTimeout(() => setUserSuccess(''), 4000);
      const remainingOnPage = users.length - 1;
      let targetPage = currentPage;
      if (remainingOnPage === 0 && currentPage > 1) {
        targetPage = currentPage - 1;
        setCurrentPage(targetPage);
      }
      await fetchUsers(userRoleSubTab, targetPage, pageSize);
      await fetchStats();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa người dùng');
    } finally {
      setActionLoading(null);
    }
  };

  // Category Actions
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setActionLoading('create-cat');
    try {
      await api.post('/categories', { name: newCatName, description: newCatDesc });
      setNewCatName('');
      setNewCatDesc('');
      await fetchCategories();
      await fetchStats();
    } catch (err) {
      console.error('Failed to create category:', err);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa danh mục môn học "${name}"?`)) return;
    setActionLoading(id);
    try {
      await api.delete(`/categories/${id}`);
      await fetchCategories();
      await fetchStats();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Lỗi khi xóa danh mục');
    } finally {
      setActionLoading(null);
    }
  };

  // Material Actions
  const handleDeleteMaterial = async (id: string, title: string) => {
    if (!window.confirm(`Xóa vĩnh viễn bài học "${title}" khỏi hệ thống?`)) return;
    setActionLoading(id);
    try {
      await api.delete(`/materials/${id}`);
      await fetchMaterials();
      await fetchStats();
    } catch (err) {
      console.error('Failed to delete material:', err);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <ProtectedRoute allowedRoles={['admin']}>
      <div className="min-h-screen py-8 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-red-600 mb-1 block">
              Khu vực Quản trị tối cao
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              Dashboard Quản Trị Hệ Thống
            </h1>
          </div>

          {/* Stats Cards */}
          {stats && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
              <div className="rounded-3xl border border-white/70 bg-white/92 backdrop-blur-md p-5 shadow-sm">
                <span className="text-sm font-semibold text-slate-600 block mb-1">Tổng người dùng</span>
                <p className="text-3xl font-extrabold text-slate-900">{stats.totalUsers}</p>
                <span className="text-xs text-slate-500 font-medium">
                  {stats.totalTeachers} GV / {stats.totalStudents} HS
                </span>
              </div>

              <div className="rounded-3xl border border-white/70 bg-white/92 backdrop-blur-md p-5 shadow-sm">
                <span className="text-sm font-semibold text-slate-600 block mb-1">Tổng bài học</span>
                <p className="text-3xl font-extrabold text-brand-blue">{stats.totalMaterials}</p>
                <span className="text-xs text-slate-500 font-medium">
                  {stats.publishedMaterials} đã đăng / {stats.draftMaterials} nháp
                </span>
              </div>

              <div className="rounded-3xl border border-white/70 bg-white/92 backdrop-blur-md p-5 shadow-sm">
                <span className="text-sm font-semibold text-slate-600 block mb-1">Môn học</span>
                <p className="text-3xl font-extrabold text-emerald-600">{stats.totalCategories}</p>
                <span className="text-xs text-slate-500 font-medium">Đang kích hoạt</span>
              </div>

              <div className="rounded-3xl border border-white/70 bg-white/92 backdrop-blur-md p-5 shadow-sm">
                <span className="text-sm font-semibold text-slate-600 block mb-1">Lượt truy cập</span>
                <p className="text-3xl font-extrabold text-indigo-600">{stats.totalViews}</p>
                <span className="text-xs text-slate-500 font-medium">Lượt xem tài liệu</span>
              </div>

              <div className="rounded-3xl border border-white/70 bg-white/92 backdrop-blur-md p-5 shadow-sm">
                <span className="text-sm font-semibold text-slate-600 block mb-1">Hệ thống</span>
                <p className="text-xl font-extrabold text-emerald-600">Online</p>
                <span className="text-xs text-slate-500 font-medium">Hoạt động bình thường</span>
              </div>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-200 mb-6 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-2 border-b-2 py-3.5 px-4 text-sm sm:text-base font-bold transition-all ${
                activeTab === 'users'
                  ? 'border-brand-blue text-brand-blue'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="h-4.5 w-4.5" />
              <span>Quản lý Người dùng ({stats?.totalUsers ?? users.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`flex items-center gap-2 border-b-2 py-3.5 px-4 text-sm sm:text-base font-bold transition-all ${
                activeTab === 'categories'
                  ? 'border-brand-blue text-brand-blue'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FolderTree className="h-4.5 w-4.5" />
              <span>Quản lý Môn học ({categories.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('materials')}
              className={`flex items-center gap-2 border-b-2 py-3.5 px-4 text-sm sm:text-base font-bold transition-all ${
                activeTab === 'materials'
                  ? 'border-brand-blue text-brand-blue'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <BookOpen className="h-4.5 w-4.5" />
              <span>Toàn bộ Học liệu ({materials.length})</span>
            </button>
          </div>

          {/* Tab 1: Users */}
          {activeTab === 'users' && (
            <div className="space-y-6">
              {/* Header Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    Danh Sách Tài Khoản Hệ Thống
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Chỉ Quản trị viên mới có quyền tạo và phân vai trò cho Giáo viên và Học sinh qua Gmail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddUserModal}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-brand-blue-dark active:scale-95 transition-all shrink-0"
                >
                  <UserPlus className="h-4.5 w-4.5" />
                  <span>Tạo người dùng mới</span>
                </button>
              </div>

              {/* Notification Alerts */}
              {userSuccess && (
                <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm font-medium text-emerald-800">
                  <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
                  <span>{userSuccess}</span>
                </div>
              )}
              {userError && !showAddUserModal && (
                <div className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 p-4 text-sm font-medium text-red-700">
                  <XCircle className="h-5 w-5 text-red-500 shrink-0" />
                  <span>{userError}</span>
                </div>
              )}
              {emailFallbackNotice && (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 sm:p-5 text-sm text-amber-950 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-amber-950">
                          {emailFallbackNotice.error
                            ? `Tài khoản "${emailFallbackNotice.fullName}" đã được lưu nhưng gửi email thất bại`
                            : `Mật khẩu khởi tạo tự động cho "${emailFallbackNotice.fullName}" (chưa gửi email)`}
                        </p>
                        {emailFallbackNotice.error && (
                          <p className="text-xs text-amber-800 mt-1">
                            Chi tiết lỗi: <span className="font-mono">{emailFallbackNotice.error}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEmailFallbackNotice(null)}
                      className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
                      title="Đóng thông báo"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {emailFallbackNotice.generatedPassword && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-amber-200 px-3.5 py-2.5">
                      <div className="text-xs sm:text-sm">
                        <span className="text-slate-500">Email: </span>
                        <span className="font-mono font-semibold text-slate-800 mr-3">
                          {emailFallbackNotice.email}
                        </span>
                        <span className="text-slate-500">Mật khẩu tạm (hiển thị 1 lần): </span>
                        <span className="inline-block rounded bg-amber-100 px-2 py-0.5 font-mono font-extrabold text-slate-900 select-all">
                          {emailFallbackNotice.generatedPassword}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyFallbackPassword(emailFallbackNotice.generatedPassword!)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        {copiedFallbackPwd ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Đã sao chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Sao chép mật khẩu</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {emailFallbackNotice.error && emailFallbackNotice.userId && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleResendWelcomeEmail(
                            emailFallbackNotice.userId,
                            emailFallbackNotice.email,
                            emailFallbackNotice.fullName,
                            true
                          )
                        }
                        disabled={resendingUserId === emailFallbackNotice.userId}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-blue-dark disabled:opacity-50"
                      >
                        {resendingUserId === emailFallbackNotice.userId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>Thử gửi lại email</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 3 Sub-Tabs: Học sinh / Giáo viên / Quản trị viên */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSubTabChange('student')}
                  className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition-all ${
                    userRoleSubTab === 'student'
                      ? 'bg-brand-blue text-white shadow-sm'
                      : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                  }`}
                >
                  <span>🎒 Học sinh</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${
                      userRoleSubTab === 'student'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {stats?.totalStudents ?? 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSubTabChange('teacher')}
                  className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition-all ${
                    userRoleSubTab === 'teacher'
                      ? 'bg-brand-blue text-white shadow-sm'
                      : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                  }`}
                >
                  <span>👨‍🏫 Giáo viên</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${
                      userRoleSubTab === 'teacher'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {stats?.totalTeachers ?? 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSubTabChange('admin')}
                  className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition-all ${
                    userRoleSubTab === 'admin'
                      ? 'bg-brand-blue text-white shadow-sm'
                      : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                  }`}
                >
                  <span>👑 Quản trị viên</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${
                      userRoleSubTab === 'admin'
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {stats?.totalAdmins ?? 0}
                  </span>
                </button>
              </div>

              {/* Users Table Card */}
              <div className="rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-700">
                    <thead className="border-b border-slate-100 bg-slate-50/70 text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="px-5 py-4">Họ và tên</th>
                        <th className="px-4 py-4">Địa chỉ Gmail</th>
                        <th className="px-4 py-4">Vai trò</th>
                        <th className="px-4 py-4">Trạng thái</th>
                        <th className="px-5 py-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loadingUsers ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-500">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Loader2 className="h-6 w-6 animate-spin text-brand-blue" />
                              <span className="text-sm font-medium">Đang tải danh sách người dùng...</span>
                            </div>
                          </td>
                        </tr>
                      ) : users.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-500">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Users className="h-8 w-8 text-slate-300" />
                              <p className="text-sm font-semibold text-slate-600">
                                Không tìm thấy người dùng nào thuộc nhóm này
                              </p>
                              <button
                                type="button"
                                onClick={handleOpenAddUserModal}
                                className="mt-1 text-xs font-bold text-brand-blue hover:underline"
                              >
                                + Tạo tài khoản mới ngay
                              </button>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        users.map((u) => {
                          const isSuperAdmin = u.email === 'hailua112003@gmail.com';
                          const userId = u.id || (u as any)._id;

                          return (
                            <tr key={userId} className="hover:bg-slate-50/60 transition-colors">
                              <td className="px-5 py-4 font-bold text-slate-900 text-sm sm:text-base">
                                <div className="flex items-center gap-2">
                                  <span>{u.fullName}</span>
                                  {isSuperAdmin && (
                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                      Super Admin
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-4 text-slate-600 font-mono text-xs sm:text-sm">
                                <div>{u.email}</div>
                                {u.welcomeEmailSentAt && (
                                  <div className="mt-0.5 font-sans text-[11px] text-emerald-600 font-medium">
                                    Đã gửi email:{' '}
                                    {new Date(u.welcomeEmailSentAt).toLocaleDateString('vi-VN')}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-4">
                                {u.role === 'admin' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200/80 px-2.5 py-1 text-xs font-extrabold text-red-700">
                                    👑 Quản trị viên
                                  </span>
                                ) : u.role === 'teacher' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-xs font-bold text-amber-800">
                                    👨‍🏫 Giáo viên
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200/80 px-2.5 py-1 text-xs font-semibold text-brand-blue">
                                    🎒 Học sinh
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-4">
                                {(u as any).isActive === false ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200/80 px-3 py-1 text-xs font-bold text-red-700">
                                    Đã khóa
                                  </span>
                                ) : u.activationStatus === 'pending' ? (
                                  <span
                                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800"
                                    title="Người dùng chưa đăng nhập lần đầu sau khi được cấp tài khoản"
                                  >
                                    Chờ kích hoạt
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/70 px-3 py-1 text-xs font-bold text-emerald-700">
                                    Hoạt động
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {!isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleResendWelcomeEmail(userId, u.email, u.fullName)}
                                      disabled={
                                        resendingUserId === userId || (u as any).isActive === false
                                      }
                                      className="rounded-lg p-1.5 text-brand-blue hover:bg-sky-50 hover:text-brand-blue-dark disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                      title={
                                        (u as any).isActive === false
                                          ? 'Mở khóa tài khoản trước khi gửi lại email đăng nhập'
                                          : 'Gửi lại email hướng dẫn đăng nhập (tạo mật khẩu khởi tạo mới)'
                                      }
                                    >
                                      {resendingUserId === userId ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <Send className="h-4 w-4" />
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditModal(u)}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-sky-50 hover:text-brand-blue transition-colors"
                                    title="Chỉnh sửa thông tin tài khoản"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  {!isSuperAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUser(userId, u.email, u.fullName)}
                                      disabled={actionLoading === userId}
                                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700 transition-colors"
                                      title="Xóa tài khoản này"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                  {/* Left: Record summary & Page Size Selector */}
                  <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                    <span className="text-slate-500 font-medium">
                      {totalUserRecords > 0 ? (
                        <>
                          Hiển thị{' '}
                          <span className="font-bold text-slate-800">
                            {(currentPage - 1) * pageSize + 1}
                          </span>{' '}
                          -{' '}
                          <span className="font-bold text-slate-800">
                            {Math.min(currentPage * pageSize, totalUserRecords)}
                          </span>{' '}
                          trên tổng số{' '}
                          <span className="font-bold text-slate-800">{totalUserRecords}</span>{' '}
                          người dùng
                        </>
                      ) : (
                        'Không có người dùng nào'
                      )}
                    </span>

                    <div className="flex items-center gap-1.5 text-slate-600">
                      <span className="text-xs">Hiển thị</span>
                      <select
                        value={pageSize}
                        onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-brand-blue"
                      >
                        <option value={10}>10</option>
                        <option value={20}>20</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                      <span className="text-xs">/ trang</span>
                    </div>
                  </div>

                  {/* Right: Pagination Controls */}
                  {totalUserPages > 1 && (
                    <div className="flex items-center gap-1">
                      {/* First Page << */}
                      <button
                        type="button"
                        onClick={() => setCurrentPage(1)}
                        disabled={currentPage === 1 || loadingUsers}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        title="Trang đầu tiên"
                      >
                        <ChevronsLeft className="h-4 w-4" />
                      </button>

                      {/* Previous Page < */}
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1 || loadingUsers}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        title="Trang trước"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      {/* Page Numbers */}
                      <div className="flex items-center gap-1 px-1">
                        {getPaginationItems(currentPage, totalUserPages).map((item, idx) => {
                          if (item === '...') {
                            return (
                              <span
                                key={`ellipsis-${idx}`}
                                className="flex h-9 w-9 items-center justify-center text-slate-400 font-bold select-none cursor-default"
                              >
                                ...
                              </span>
                            );
                          }
                          const pageNumber = item as number;
                          const isCurrent = pageNumber === currentPage;
                          return (
                            <button
                              key={`page-${pageNumber}`}
                              type="button"
                              onClick={() => setCurrentPage(pageNumber)}
                              disabled={loadingUsers}
                              className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition-all ${
                                isCurrent
                                  ? 'bg-brand-blue text-white shadow-xs'
                                  : 'text-slate-700 hover:bg-slate-200/70'
                              }`}
                            >
                              {pageNumber}
                            </button>
                          );
                        })}
                      </div>

                      {/* Next Page > */}
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.min(totalUserPages, p + 1))}
                        disabled={currentPage === totalUserPages || loadingUsers}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        title="Trang tiếp theo"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>

                      {/* Last Page >> */}
                      <button
                        type="button"
                        onClick={() => setCurrentPage(totalUserPages)}
                        disabled={currentPage === totalUserPages || loadingUsers}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        title="Trang cuối cùng"
                      >
                        <ChevronsRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Categories */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              {/* Create Category Form */}
              <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xs">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-3">Thêm Môn học / Danh mục mới</h3>
                <form onSubmit={handleCreateCategory} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Tên môn học (Ví dụ: Lịch sử, Địa lý...)"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm sm:text-base focus:outline-none focus:border-brand-blue"
                  />
                  <input
                    type="text"
                    placeholder="Mô tả ngắn"
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm sm:text-base focus:outline-none focus:border-brand-blue"
                  />
                  <button
                    type="submit"
                    disabled={actionLoading === 'create-cat'}
                    className="rounded-xl bg-brand-blue px-6 py-3 text-sm sm:text-base font-bold text-white hover:bg-brand-blue-dark shadow-xs"
                  >
                    Thêm môn học
                  </button>
                </form>
              </div>

              {/* Categories List */}
              <div className="rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <table className="w-full text-left text-sm text-slate-700">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-5 py-4">Tên môn học</th>
                      <th className="px-4 py-4">Đường dẫn Slug</th>
                      <th className="px-4 py-4">Số bài học</th>
                      <th className="px-5 py-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categories.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-4 font-bold text-slate-900 text-sm sm:text-base">{c.name}</td>
                        <td className="px-4 py-4 font-mono text-xs sm:text-sm text-slate-500">{c.slug}</td>
                        <td className="px-4 py-4 font-semibold text-slate-800 text-sm">{c.materialCount || 0}</td>
                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c.id, c.name)}
                            disabled={actionLoading === c.id}
                            className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                            title="Xóa danh mục"
                          >
                            <Trash2 className="h-4.5 w-4.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Materials */}
          {activeTab === 'materials' && (
            <div className="rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <table className="w-full text-left text-sm text-slate-700">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-5 py-4">Tiêu đề bài học</th>
                    <th className="px-4 py-4">Môn học</th>
                    <th className="px-4 py-4">Tác giả / Giáo viên</th>
                    <th className="px-4 py-4">Trạng thái</th>
                    <th className="px-5 py-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {materials.map((m) => {
                    const subject = typeof m.subjectId === 'object' ? (m.subjectId as any) : null;
                    const author = typeof m.authorId === 'object' ? (m.authorId as any) : null;

                    return (
                      <tr key={m._id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-4 font-bold text-slate-900 max-w-xs truncate text-sm sm:text-base">
                          {m.title}
                        </td>
                        <td className="px-4 py-4">
                          <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs sm:text-sm font-semibold text-brand-blue">
                            {subject?.name || 'Môn học'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-xs sm:text-sm text-slate-600">
                          {author?.fullName || 'Giáo viên'}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              m.status === 'published'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {m.status === 'published' ? 'Đã đăng' : 'Bản nháp'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/tai-lieu/chi-tiet?slug=${m.slug}`}
                              target="_blank"
                              className="rounded-lg p-2 text-slate-400 hover:text-brand-blue"
                              title="Xem bài học"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDeleteMaterial(m._id, m.title)}
                              disabled={actionLoading === m._id}
                              className="rounded-lg p-2 text-red-400 hover:text-red-600"
                              title="Xóa bài học"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Edit User Modal */}
          {editingUser && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200"
              onClick={(e) => {
                if (e.target === e.currentTarget) handleCloseEditModal();
              }}
            >
              <div className="relative w-full max-w-lg rounded-3xl border border-white/70 bg-white p-6 sm:p-8 shadow-2xl space-y-6">
                {/* Modal Header */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
                      <Pencil className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        Chỉnh Sửa Tài Khoản Người Dùng
                      </h3>
                      <p className="text-xs text-slate-500">
                        Cập nhật thông tin họ tên, vai trò và trạng thái truy cập
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseEditModal}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                    title="Đóng modal"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Modal Error Alert */}
                {editError && (
                  <div className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs sm:text-sm font-medium text-red-700">
                    <XCircle className="h-4.5 w-4.5 text-red-500 shrink-0" />
                    <span>{editError}</span>
                  </div>
                )}

                {/* Modal Form */}
                <form onSubmit={handleUpdateUser} className="space-y-4">
                  {/* Name Field */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Họ và tên người dùng <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      placeholder="Nhập họ và tên..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 transition-all"
                    />
                  </div>

                  {/* Email Field (Disabled) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Địa chỉ Gmail
                      </label>
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                        <Lock className="h-3 w-3" />
                        Cố định, không thể chỉnh sửa
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="email"
                        disabled
                        value={editingUser.email}
                        className="w-full rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-sm text-slate-500 cursor-not-allowed select-none font-mono"
                      />
                      <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                        <Mail className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Địa chỉ Gmail dùng để định danh và đăng nhập, không được phép chỉnh sửa.
                    </p>
                  </div>

                  {/* Role & Status Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Role Field */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Vai trò hệ thống <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as any)}
                        disabled={editingUser.email === 'hailua112003@gmail.com'}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                      >
                        <option value="student">🎒 Học sinh</option>
                        <option value="teacher">👨‍🏫 Giáo viên</option>
                        <option value="admin">👑 Quản trị viên</option>
                      </select>
                      {editingUser.email === 'hailua112003@gmail.com' && (
                        <p className="text-[10px] text-amber-600 mt-1">Super Admin không thể đổi vai trò</p>
                      )}
                    </div>

                    {/* Status Field */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Trạng thái tài khoản <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={editIsActive ? 'active' : 'inactive'}
                        onChange={(e) => setEditIsActive(e.target.value === 'active')}
                        disabled={editingUser.email === 'hailua112003@gmail.com'}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                      >
                        <option value="active">🟢 Hoạt động (Bình thường)</option>
                        <option value="inactive">🔴 Đã khóa (Tạm ngưng)</option>
                      </select>
                      {editingUser.email === 'hailua112003@gmail.com' ? (
                        <p className="text-[10px] text-amber-600 mt-1">Super Admin không thể bị khóa</p>
                      ) : editingUser.activationStatus === 'pending' && editIsActive ? (
                        <p className="text-[10px] text-amber-700 mt-1">
                          Đang chờ kích hoạt — sẽ tự chuyển sang Hoạt động khi người dùng đăng nhập lần đầu.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Modal Actions */}
                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-6">
                    <button
                      type="button"
                      onClick={handleCloseEditModal}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={editLoading}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-brand-blue-dark active:scale-95 disabled:opacity-50 transition-all"
                    >
                      {editLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <span>Lưu thay đổi</span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Add User Modal */}
          {showAddUserModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setShowAddUserModal(false);
                  setUserError('');
                }
              }}
            >
              <div className="relative w-full max-w-lg rounded-3xl border border-white/70 bg-white p-6 sm:p-8 shadow-2xl space-y-6">
                {/* Modal Header */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
                      <UserPlus className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        Tạo Người Dùng Mới
                      </h3>
                      <p className="text-xs text-slate-500">
                        Cấp tài khoản đăng nhập qua Gmail cho Học sinh, Giáo viên hoặc Quản trị viên
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddUserModal(false);
                      setUserError('');
                    }}
                    className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                    title="Đóng modal"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Modal Error Alert */}
                {userError && (
                  <div className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs sm:text-sm font-medium text-red-700">
                    <XCircle className="h-4.5 w-4.5 text-red-500 shrink-0" />
                    <span>{userError}</span>
                  </div>
                )}

                {/* Modal Form */}
                <form onSubmit={handleCreateUser} className="space-y-4">
                  {/* Name Field */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Họ và tên người dùng <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ví dụ: Trần Văn Nam"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 transition-all"
                    />
                  </div>

                  {/* Gmail Field */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Địa chỉ Gmail <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        required
                        placeholder="tennguoidung@gmail.com"
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 font-mono transition-all"
                      />
                      <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                        <Mail className="h-4 w-4" />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Địa chỉ bắt buộc phải có đuôi <code className="text-slate-600 font-semibold">@gmail.com</code> để xác thực tài khoản.
                    </p>
                  </div>

                  {/* Role Field */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Phân quyền vai trò <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as any)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 transition-all"
                    >
                      <option value="student">🎒 Học sinh</option>
                      <option value="teacher">👨‍🏫 Giáo viên</option>
                      <option value="admin">👑 Quản trị viên</option>
                    </select>
                  </div>

                  {/* Send Notification Email Checkbox */}
                  <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-3">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={sendWelcomeEmail}
                        onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-blue focus:ring-brand-blue"
                      />
                      <div>
                        <span className="block text-xs sm:text-sm font-bold text-slate-800">
                          Gửi email thông báo &amp; hướng dẫn đăng nhập
                        </span>
                        <span className="block text-[11px] text-slate-600 mt-0.5">
                          Hệ thống tự động gửi email chứa họ tên, Gmail, mật khẩu khởi tạo và liên kết đăng nhập tới hộp thư người dùng.
                        </span>
                      </div>
                    </label>

                    <div className="border-t border-sky-200/70 pt-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-brand-blue shrink-0" />
                          <span className="text-xs font-bold text-slate-800">
                            Tự động tạo mật khẩu khởi tạo an toàn
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={autoGeneratePassword}
                          onClick={() => {
                            setAutoGeneratePassword((prev) => !prev);
                            setNewUserPassword('');
                          }}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            autoGeneratePassword ? 'bg-brand-blue' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              autoGeneratePassword ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </label>
                    </div>
                  </div>

                  {/* Password Field (Shown only when Admin toggles manual password) */}
                  {autoGeneratePassword ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
                      Máy chủ sẽ tự động sinh mật khẩu ngẫu nhiên gồm 10 ký tự an toàn
                      {sendWelcomeEmail
                        ? ' và gửi thẳng vào hộp thư Gmail của người dùng.'
                        : ' và hiển thị một lần sau khi tạo để bạn bàn giao thủ công.'}
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Mật khẩu khởi tạo thủ công <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        minLength={6}
                        placeholder="Tối thiểu 6 ký tự"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 font-mono transition-all"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        {sendWelcomeEmail
                          ? 'Mật khẩu này sẽ được gửi kèm trong email hướng dẫn đăng nhập và lưu ở dạng băm an toàn trong cơ sở dữ liệu.'
                          : 'Mật khẩu được băm an toàn SHA-256 phía client trước khi truyền về server.'}
                      </p>
                    </div>
                  )}

                  {/* Modal Actions */}
                  <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 mt-6">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddUserModal(false);
                        setUserError('');
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      Đóng
                    </button>
                    <button
                      type="submit"
                      disabled={actionLoading === 'create-user'}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-blue px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-brand-blue-dark active:scale-95 disabled:opacity-50 transition-all"
                    >
                      {actionLoading === 'create-user' ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>
                            {sendWelcomeEmail ? 'Đang tạo & gửi email...' : 'Đang tạo tài khoản...'}
                          </span>
                        </>
                      ) : (
                        <span>
                          {sendWelcomeEmail ? 'Tạo tài khoản & Gửi email' : 'Lưu & Tạo người dùng'}
                        </span>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
