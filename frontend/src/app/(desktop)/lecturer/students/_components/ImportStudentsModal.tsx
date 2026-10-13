"use client";
import { useState, useRef } from 'react';
import {
  PiX,
  PiUploadSimple,
  PiDownloadSimple,
  PiFileXls,
  PiCheckCircle,
  PiXCircle,
  PiWarningCircle,
  PiInfo,
  PiArrowLeft,
  PiSpinnerGap,
  PiExport,
  PiUserPlus,
  PiUsersThree,
} from 'react-icons/pi';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import toast from 'react-hot-toast';
import {
  useImportStudentsExcel,
  downloadImportTemplate,
  ImportStudentsResponse,
} from '@/lib/api/hooks/classes';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  classes: { sectionId: string; label: string }[];
  defaultSectionId?: string;
}

type FilterStatus = 'all' | 'created' | 'enrolled' | 'skipped' | 'failed';

export default function ImportStudentsModal({
  isOpen,
  onClose,
  classes,
  defaultSectionId,
}: Props) {
  const t = useTranslations('Lecturer.ImportStudentsModal');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    defaultSectionId || classes[0]?.sectionId || '',
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [result, setResult] = useState<ImportStudentsResponse | null>(null);
  const [isCommitted, setIsCommitted] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isExportingReport, setIsExportingReport] = useState(false);

  const { mutateAsync: importExcel, isPending } = useImportStudentsExcel();

  if (!isOpen) return null;

  const handleReset = () => {
    setSelectedFile(null);
    setResult(null);
    setStep(1);
    setIsCommitted(false);
    setFilterStatus('all');
    setSearchFilter('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  };

  const validateAndSetFile = (file: File) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.csv')) {
      toast.error(t('supportedFormats'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('fileSizeExceeded'));
      return;
    }
    setSelectedFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      await downloadImportTemplate();
      toast.success(t('downloadTemplate'));
    } catch {
      toast.error(t('errorOccurred'));
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handlePreview = async () => {
    if (!selectedSectionId) {
      toast.error(t('pleaseSelectClass'));
      return;
    }
    if (!selectedFile) {
      toast.error(t('pleaseSelectFile'));
      return;
    }

    try {
      const data = await importExcel({
        sectionId: selectedSectionId,
        file: selectedFile,
        dryRun: true,
      });
      setResult(data);
      setIsCommitted(false);
      setStep(2);
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : t('errorOccurred');
      toast.error(errMsg);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedSectionId || !selectedFile) return;

    try {
      const data = await importExcel({
        sectionId: selectedSectionId,
        file: selectedFile,
        dryRun: false,
      });
      setResult(data);
      setIsCommitted(true);
      toast.success(t('importSuccess'));
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : t('errorOccurred');
      toast.error(errMsg);
    }
  };

  const handleExportResultExcel = async () => {
    if (!result) return;
    try {
      setIsExportingReport(true);
      // Dynamic import ExcelJS client-side to save bundle size
      const ExcelJSModule = await import('exceljs');
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Smart Attendance System';
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet('Ket_Qua_Import');

      // Title header
      worksheet.mergeCells('A1:F1');
      const titleCell = worksheet.getCell('A1');
      titleCell.value = 'BÁO CÁO KẾT QUẢ NHẬP DANH SÁCH SINH VIÊN';
      titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF003366' },
      };
      titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.getRow(1).height = 30;

      // Summary statistics
      worksheet.addRow([]);
      worksheet.addRow(['Lớp học phần:', classes.find((c) => c.sectionId === selectedSectionId)?.label || selectedSectionId]);
      worksheet.addRow(['Tổng số dòng:', result.summary.totalRows]);
      worksheet.addRow(['Tạo mới & thêm vào lớp:', result.summary.created]);
      worksheet.addRow(['Thêm vào lớp (đã có TK):', result.summary.enrolled]);
      worksheet.addRow(['Đã có trong lớp (Bỏ qua):', result.summary.skipped]);
      worksheet.addRow(['Lỗi / Không hợp lệ:', result.summary.failed]);
      worksheet.addRow([
        'Mật khẩu mặc định tài khoản mới:',
        (result.summary as any).defaultPassword || result.summary.defaultPasswordNotice || '12345678',
      ]);
      worksheet.addRow([]);

      // Table Header
      const headerRowIndex = 11;
      const headers = ['STT', 'Dòng', 'MSSV', 'Họ và tên', 'Email', 'Trạng thái', 'Ghi chú / Lý do'];
      const headerRow = worksheet.getRow(headerRowIndex);
      headerRow.values = headers;
      headerRow.height = 24;
      headerRow.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF1E293B' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });

      // Data rows
      result.details.forEach((item, index) => {
        const row = worksheet.addRow([
          index + 1,
          item.rowNumber,
          item.mssv,
          item.fullName,
          item.email,
          item.status === 'created'
            ? 'Tạo mới'
            : item.status === 'enrolled'
            ? 'Thêm vào lớp'
            : item.status === 'skipped'
            ? 'Bỏ qua'
            : 'Lỗi',
          item.reason || '',
        ]);

        row.alignment = { vertical: 'middle' };
        row.eachCell((cell, colNumber) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
          if (colNumber === 1 || colNumber === 2 || colNumber === 3) {
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
          }
          if (colNumber === 6) {
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.font = { bold: true };
            if (item.status === 'created') {
              cell.font = { color: { argb: 'FF15803D' }, bold: true };
            } else if (item.status === 'enrolled') {
              cell.font = { color: { argb: 'FF1D4ED8' }, bold: true };
            } else if (item.status === 'skipped') {
              cell.font = { color: { argb: 'FFB45309' }, bold: true };
            } else {
              cell.font = { color: { argb: 'FFB91C1C' }, bold: true };
            }
          }
        });
      });

      // Column widths
      worksheet.columns = [
        { width: 8 },  // STT
        { width: 8 },  // Dòng
        { width: 14 }, // MSSV
        { width: 28 }, // Họ và tên
        { width: 30 }, // Email
        { width: 18 }, // Trạng thái
        { width: 45 }, // Ghi chú
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        `Ket_qua_import_sinh_vien_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);

      toast.success(t('exportReport'));
    } catch {
      toast.error(t('errorOccurred'));
    } finally {
      setIsExportingReport(false);
    }
  };

  const filteredDetails = (result?.details || []).filter((item) => {
    if (filterStatus !== 'all' && item.status !== filterStatus) return false;
    if (searchFilter) {
      const q = searchFilter.toLowerCase();
      return (
        item.mssv.toLowerCase().includes(q) ||
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.reason && item.reason.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const canCommit =
    result &&
    !isCommitted &&
    (result.summary.created > 0 || result.summary.enrolled > 0);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="bg-surface-card rounded-2xl border border-surface-border w-full max-w-4xl shadow-2xl animate-fade-in-up flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-surface-border shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20">
              <PiFileXls size={24} />
            </div>
            <div>
              <h2 className="font-heading text-lg font-bold text-text-primary">
                {t('title')}
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                {step === 1
                  ? t('supportedFormats')
                  : `${t('summaryTitle')} (${t('rowsCount', { count: result?.summary.totalRows || 0 })})`}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isPending}
            className="p-2 rounded-xl hover:bg-surface-card-hover text-text-muted trans-all disabled:opacity-50"
          >
            <PiX size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar flex-1">
          {step === 1 ? (
            /* STEP 1: UPLOAD & PREVIEW CONFIG */
            <>
              {/* Class Selection */}
              <div>
                <label className="block text-sm font-semibold text-text-primary mb-2">
                  {t('selectClass')}
                </label>
                <select
                  value={selectedSectionId}
                  onChange={(e) => setSelectedSectionId(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-surface-border bg-surface-input text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500/20 trans-all cursor-pointer"
                >
                  {classes.map((c) => (
                    <option key={c.sectionId} value={c.sectionId}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Template Download Option */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-500/5 border border-amber-500/15">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600">
                    <PiDownloadSimple size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-text-primary">
                      {t('downloadTemplate')}
                    </h4>
                    <p className="text-xs text-text-muted">
                      {t('downloadTemplateDesc')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleDownloadTemplate}
                  disabled={isDownloadingTemplate}
                  className="px-4 py-2 rounded-xl bg-surface-card border border-surface-border text-xs font-semibold text-text-primary hover:bg-surface-card-hover hover:border-amber-500/30 text-amber-600 trans-all flex items-center gap-1.5 shrink-0"
                >
                  {isDownloadingTemplate ? (
                    <PiSpinnerGap className="animate-spin" size={14} />
                  ) : (
                    <PiDownloadSimple size={14} />
                  )}
                  {t('downloadTemplateBtn')}
                </button>
              </div>

              {/* Drag & Drop File Area */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {!selectedFile ? (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={clsx(
                      'border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer trans-all flex flex-col items-center justify-center gap-3',
                      isDragging
                        ? 'border-amber-500 bg-amber-500/10 scale-[0.99]'
                        : 'border-surface-border hover:border-amber-500/40 hover:bg-surface-card-hover',
                    )}
                  >
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                      <PiUploadSimple size={28} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary">
                        {t('dropzonePlaceholder')}
                      </p>
                      <p className="text-xs text-text-muted mt-1">
                        {t('supportedFormats')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl border border-surface-border bg-surface-input flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                        <PiFileXls size={24} />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-text-primary">
                          {selectedFile.name}
                        </p>
                        <p className="text-xs text-text-muted">
                          {formatFileSize(selectedFile.size)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold text-text-secondary hover:text-amber-600 trans-all"
                      >
                        {t('changeFile')}
                      </button>
                      <button
                        onClick={() => setSelectedFile(null)}
                        className="p-1.5 rounded-xl hover:bg-surface-card text-text-muted hover:text-red-500 trans-all"
                      >
                        <PiX size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Password notice box */}
              <div className="p-4 rounded-2xl bg-blue-500/5 border border-blue-500/15 flex items-start gap-3">
                <PiInfo className="text-blue-500 shrink-0 mt-0.5" size={18} />
                <div className="text-xs text-text-muted leading-relaxed">
                  <span className="font-semibold text-text-primary">{t('rulesTitle')} </span>
                  {t('rulesDesc1')}{' '}
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400">12345678</span>{' '}
                  {t('rulesDesc2')}
                </div>
              </div>
            </>
          ) : (
            /* STEP 2: SUMMARY & DETAILS INSPECTION */
            <>
              {isCommitted && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
                  <PiCheckCircle size={22} className="shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold">{t('importSuccess')}</h4>
                    <p className="text-xs opacity-90">{t('importSuccessMsg')}</p>
                  </div>
                </div>
              )}

              {/* Summary Metrics Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Created */}
                <div className="p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-emerald-600 mb-1">
                    <span className="text-xs font-semibold">{t('createdCount')}</span>
                    <PiUserPlus size={18} />
                  </div>
                  <div className="text-2xl font-bold font-heading text-emerald-600">
                    {result?.summary.created || 0}
                  </div>
                </div>

                {/* Enrolled */}
                <div className="p-4 rounded-2xl border border-blue-500/20 bg-blue-500/5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-blue-600 mb-1">
                    <span className="text-xs font-semibold">{t('enrolledCount')}</span>
                    <PiUsersThree size={18} />
                  </div>
                  <div className="text-2xl font-bold font-heading text-blue-600">
                    {result?.summary.enrolled || 0}
                  </div>
                </div>

                {/* Skipped */}
                <div className="p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-amber-600 mb-1">
                    <span className="text-xs font-semibold">{t('skippedCount')}</span>
                    <PiWarningCircle size={18} />
                  </div>
                  <div className="text-2xl font-bold font-heading text-amber-600">
                    {result?.summary.skipped || 0}
                  </div>
                </div>

                {/* Failed */}
                <div className="p-4 rounded-2xl border border-red-500/20 bg-red-500/5 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-red-600 mb-1">
                    <span className="text-xs font-semibold">{t('failedCount')}</span>
                    <PiXCircle size={18} />
                  </div>
                  <div className="text-2xl font-bold font-heading text-red-600">
                    {result?.summary.failed || 0}
                  </div>
                </div>
              </div>

              {/* Password notice banner */}
              {(result?.summary.created || 0) > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                    <PiInfo size={16} className="shrink-0" />
                    <span>{t('defaultPasswordNotice')}</span>
                  </div>
                  <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs">
                    {(result?.summary as any)?.defaultPassword || result?.summary?.defaultPasswordNotice || '12345678'}
                  </span>
                </div>
              )}

              {/* Table Filters & Export */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                {/* Status Tabs */}
                <div className="flex flex-wrap gap-1 p-1 bg-surface-input rounded-2xl border border-surface-border">
                  {(
                    [
                      { id: 'all', label: t('filterAll'), count: result?.summary.totalRows },
                      { id: 'created', label: t('filterCreated'), count: result?.summary.created },
                      { id: 'enrolled', label: t('filterEnrolled'), count: result?.summary.enrolled },
                      { id: 'skipped', label: t('filterSkipped'), count: result?.summary.skipped },
                      { id: 'failed', label: t('filterFailed'), count: result?.summary.failed },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setFilterStatus(tab.id)}
                      className={clsx(
                        'px-3 py-1.5 rounded-xl text-xs font-semibold trans-all flex items-center gap-1.5',
                        filterStatus === tab.id
                          ? 'bg-surface-card text-text-primary shadow-sm'
                          : 'text-text-muted hover:text-text-primary',
                      )}
                    >
                      {tab.label}
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-surface-border text-text-secondary">
                        {tab.count || 0}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder={t('searchTablePlaceholder')}
                    className="px-3 py-1.5 rounded-xl border border-surface-border bg-surface-input text-xs text-text-primary focus:outline-none focus:border-amber-500/40 w-full sm:w-48"
                  />
                  <button
                    onClick={handleExportResultExcel}
                    disabled={isExportingReport}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-surface-border bg-surface-card hover:bg-surface-card-hover text-text-primary text-xs font-semibold trans-all shrink-0 hover:text-amber-600"
                  >
                    {isExportingReport ? (
                      <PiSpinnerGap className="animate-spin" size={14} />
                    ) : (
                      <PiExport size={14} />
                    )}
                    {t('exportReport')}
                  </button>
                </div>
              </div>

              {/* Details Table */}
              <div className="rounded-2xl border border-surface-border overflow-hidden">
                <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-surface-input sticky top-0 border-b border-surface-border text-text-muted uppercase text-[10px] tracking-wider font-semibold z-10">
                      <tr>
                        <th className="py-2.5 px-3">{t('colRow')}</th>
                        <th className="py-2.5 px-3">{t('colStudentId')}</th>
                        <th className="py-2.5 px-3">{t('colFullName')}</th>
                        <th className="py-2.5 px-3">{t('colEmail')}</th>
                        <th className="py-2.5 px-3">{t('colStatus')}</th>
                        <th className="py-2.5 px-3">{t('colReason')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border text-text-primary">
                      {filteredDetails.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-text-muted">
                            {t('noMatchingRows')}
                          </td>
                        </tr>
                      ) : (
                        filteredDetails.map((item, idx) => (
                          <tr key={idx} className="hover:bg-surface-card-hover trans-color">
                            <td className="py-2.5 px-3 font-mono text-text-muted">
                              {item.rowNumber}
                            </td>
                            <td className="py-2.5 px-3 font-semibold font-mono">
                              {item.mssv}
                            </td>
                            <td className="py-2.5 px-3">{item.fullName}</td>
                            <td className="py-2.5 px-3 text-text-secondary">{item.email}</td>
                            <td className="py-2.5 px-3">
                              <span
                                className={clsx(
                                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold',
                                  item.status === 'created' &&
                                    'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20',
                                  item.status === 'enrolled' &&
                                    'bg-blue-500/10 text-blue-600 border border-blue-500/20',
                                  item.status === 'skipped' &&
                                    'bg-amber-500/10 text-amber-600 border border-amber-500/20',
                                  item.status === 'failed' &&
                                    'bg-red-500/10 text-red-600 border border-red-500/20',
                                )}
                              >
                                {item.status === 'created' && <PiUserPlus size={10} />}
                                {item.status === 'enrolled' && <PiUsersThree size={10} />}
                                {item.status === 'skipped' && <PiWarningCircle size={10} />}
                                {item.status === 'failed' && <PiXCircle size={10} />}
                                {item.status === 'created'
                                  ? t('statusCreated')
                                  : item.status === 'enrolled'
                                  ? t('statusEnrolled')
                                  : item.status === 'skipped'
                                  ? t('statusSkipped')
                                  : t('statusFailed')}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-text-muted text-[11px]">
                              {item.reason || (
                                item.status === 'created'
                                  ? t('defaultReasonCreated')
                                  : item.status === 'enrolled'
                                  ? t('defaultReasonEnrolled')
                                  : item.status === 'skipped'
                                  ? t('defaultReasonSkipped')
                                  : ''
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-6 border-t border-surface-border bg-surface-card flex items-center justify-between shrink-0">
          {step === 1 ? (
            <>
              <button
                onClick={handleClose}
                disabled={isPending}
                className="px-5 py-2.5 rounded-2xl border border-surface-border text-text-primary text-sm font-semibold hover:bg-surface-card-hover trans-all disabled:opacity-50"
              >
                {t('close')}
              </button>
              <button
                onClick={handlePreview}
                disabled={isPending || !selectedFile || !selectedSectionId}
                className="flex items-center gap-2 px-6 py-2.5 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                style={{
                  background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                  boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)',
                }}
              >
                {isPending && <PiSpinnerGap className="animate-spin" size={16} />}
                {isPending ? t('previewing') : t('previewBtn')}
              </button>
            </>
          ) : (
            <>
              {!isCommitted ? (
                <>
                  <button
                    onClick={() => setStep(1)}
                    disabled={isPending}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-surface-border text-text-primary text-sm font-semibold hover:bg-surface-card-hover trans-all disabled:opacity-50"
                  >
                    <PiArrowLeft size={16} />
                    {t('back')}
                  </button>
                  <button
                    onClick={handleConfirmImport}
                    disabled={isPending || !canCommit}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
                    }}
                  >
                    {isPending && <PiSpinnerGap className="animate-spin" size={16} />}
                    {isPending ? t('importing') : t('confirmImportBtn')}
                  </button>
                </>
              ) : (
                <div className="w-full flex justify-end">
                  <button
                    onClick={handleClose}
                    className="px-6 py-2.5 rounded-2xl text-white text-sm font-semibold trans-all hover:-translate-y-0.5 hover:shadow-lg"
                    style={{
                      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                      boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)',
                    }}
                  >
                    {t('close')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
