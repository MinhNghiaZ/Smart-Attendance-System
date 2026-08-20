"use client";
import { useState } from 'react';
import { PiPlus, PiMagnifyingGlass, PiTrash, PiPencilSimple } from 'react-icons/pi';
import AddNetworkModal from './_components/AddNetworkModal';
import EditNetworkModal from './_components/EditNetworkModal';
import ConfirmModal from '../_components/ConfirmModal';
import { useNetworks, useDeleteNetwork } from '@/lib/api/hooks/network';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';

export default function NetworkPage() {
  const t = useTranslations('Admin.NetworkPage');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editNetwork, setEditNetwork] = useState<any | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: networksRes, isLoading } = useNetworks(1, 100, searchQuery);
  const deleteNetworkMutation = useDeleteNetwork();

  const dataList = networksRes?.data || (Array.isArray(networksRes) ? (networksRes as any) : []);
  const filtered = dataList.filter((n: any) => 
    (n.networkName || '').toLowerCase().includes(searchQuery.toLowerCase()) || 
    (n.ipAddress || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDeleteNetwork = async () => {
    if (!deleteId) return;
    try {
      await deleteNetworkMutation.mutateAsync(deleteId);
      toast.success(t('deleteSuccess'));
      setDeleteId(null);
    } catch (err: any) {
      toast.error(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        t('deleteError')
      );
    }
  };

  return (
    <div className="h-full flex flex-col gap-6 relative">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0 animate-fade-in-up">
        <div>
          <h1 className="text-3xl font-heading font-bold text-text-primary">Quản lý Mạng / IP Whitelist</h1>
          <p className="text-text-secondary mt-1">Cấu hình các dải mạng hợp lệ cho điểm danh</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <div className="relative group">
            <PiMagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted group-focus-within:text-accent trans-color" size={20} />
            <input 
              type="text" 
              placeholder="Tìm kiếm IP..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-56 pl-11 pr-4 py-2.5 rounded-2xl bg-surface-input border border-surface-border/50 text-sm text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent trans-all"
            />
          </div>
          <button onClick={() => setIsAddOpen(true)} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl font-semibold text-sm trans-all active:scale-95 bg-accent text-white hover:bg-accent-hover shadow-lg hover:shadow-accent/25">
            <PiPlus size={18} />
            <span>Thêm Mạng</span>
          </button>
        </div>
      </div>

      <div className="bg-surface-card rounded-2xl overflow-hidden border border-surface-border shadow-sm flex-1 flex flex-col min-h-0">
        <div className="overflow-x-auto custom-scrollbar flex-1">
          <table className="w-full text-left border-collapse min-w-[600px] relative">
            <thead className="sticky top-0 z-10 bg-surface-input text-text-muted text-xs uppercase tracking-wider border-b border-surface-border">
              <tr>
                <th className="py-4 px-6 font-semibold">Tên mạng</th>
                <th className="py-4 px-6 font-semibold">Địa chỉ IP / Subnet</th>
                <th className="py-4 px-6 font-semibold text-center">Trạng thái</th>
                <th className="py-4 px-6 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((net: any) => (
                <tr key={net.networkId || net.id} className="border-b border-surface-border/50 last:border-0 hover:bg-surface-card-hover trans-all">
                  <td className="py-5 px-6 font-semibold text-text-primary">{net.networkName || 'Mạng không tên'}</td>
                  <td className="py-5 px-6 font-mono text-sm text-accent">{net.ipAddress}</td>
                  <td className="py-5 px-6 text-center">
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${net.isActive ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                      {net.isActive ? 'Hoạt động' : 'Tạm khóa'}
                    </span>
                  </td>
                  <td className="py-5 px-6 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setEditNetwork(net)}
                        className="p-2 text-text-muted hover:text-accent hover:bg-accent/10 rounded-xl trans-all"
                      >
                        <PiPencilSimple size={16} />
                      </button>
                      <button
                        onClick={() => setDeleteId(net.networkId || net.id)}
                        className="p-2 text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl trans-all"
                      >
                        <PiTrash size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-text-muted">Không có dải mạng nào được cấu hình.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AddNetworkModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} />
      <EditNetworkModal isOpen={editNetwork !== null} onClose={() => setEditNetwork(null)} network={editNetwork} />
      <ConfirmModal
        isOpen={deleteId !== null}
        title="Xác nhận xóa mạng"
        message="Bạn có chắc chắn muốn xóa dải mạng này khỏi danh sách cho phép điểm danh?"
        type="delete"
        onConfirm={handleDeleteNetwork}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
