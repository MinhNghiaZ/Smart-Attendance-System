import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { parse as parseCsvSync } from 'csv-parse/sync';

export interface ParsedStudentRow {
  rowNumber: number;
  mssv: string;
  fullName: string;
  email: string;
  isValid: boolean;
  validationError?: string;
}

export interface ParseResult {
  totalRows: number;
  validStudents: ParsedStudentRow[];
  invalidRows: ParsedStudentRow[];
}

/**
 * Normalizes header cell string by stripping Vietnamese accents (NFD),
 * converting 'đ/Đ' -> 'd/D', lowercasing, and removing whitespace/punctuation.
 *
 * Example: 'Mã SV' -> 'masv', 'Họ lót' -> 'holot', 'Tên lớp' -> 'tenlop'.
 */
export function normalizeHeader(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Safely extracts primitive text from an ExcelJS cell.
 * Handles hyperlinks, rich text, formula results, and numeric values.
 */
export function extractCellString(
  cell: ExcelJS.Cell | null | undefined,
): string {
  if (!cell || cell.value === null || cell.value === undefined) {
    return '';
  }

  const val = cell.value;

  // 1. Primitive string or number
  if (typeof val === 'string') {
    return val.trim().replace(/\u00A0/g, ' ');
  }
  if (typeof val === 'number') {
    // If integer (e.g. MSSV 2200000001), format without floating point artifacts
    return String(Math.round(val)).trim();
  }
  if (typeof val === 'boolean') {
    return String(val);
  }

  // 2. Cell Formula ({ formula: '...', result: '...' })
  if (typeof val === 'object' && val !== null && 'result' in val) {
    const res = (val as { result?: unknown }).result;
    if (res === null || res === undefined) return '';
    if (typeof res === 'number') return String(Math.round(res)).trim();
    if (typeof res === 'string') return res.trim().replace(/\u00A0/g, ' ');
    if (typeof res === 'boolean') return String(res);
    return '';
  }

  // 3. Hyperlink ({ text: '...', hyperlink: '...' })
  if (typeof val === 'object' && val !== null && 'text' in val) {
    const textVal = (val as { text?: unknown }).text;
    if (textVal === null || textVal === undefined) return '';
    if (typeof textVal === 'string')
      return textVal.trim().replace(/\u00A0/g, ' ');
    if (typeof textVal === 'number') return String(Math.round(textVal)).trim();
    return '';
  }

  // 4. Rich Text ({ richText: [{ text: '...' }, ...] })
  if (typeof val === 'object' && val !== null && 'richText' in val) {
    const richArr = (val as { richText?: Array<{ text?: string }> }).richText;
    if (Array.isArray(richArr)) {
      return richArr
        .map((part) => part.text || '')
        .join('')
        .trim()
        .replace(/\u00A0/g, ' ');
    }
  }

  return '';
}

@Injectable()
export class ExcelStudentParserService {
  private readonly logger = new Logger(ExcelStudentParserService.name);

  // Maximum student data rows accepted per import file (DoS guard)
  private readonly MAX_STUDENT_ROWS = 500;

  // Coarse total worksheet row limit (DoS / format bomb guard)
  private readonly MAX_COARSE_ROW_LIMIT = 2000;

  // Maximum columns inspected in worksheet
  private readonly MAX_COLUMN_SCAN = 25;

  // Header aliases after normalizeHeader()
  private readonly MSSV_ALIASES = ['masv', 'mssv', 'masinhvien', 'studentid'];
  private readonly HO_LOT_ALIASES = ['holot', 'hodem', 'ho'];
  private readonly TEN_ALIASES = ['ten', 'tensv'];
  private readonly HO_VA_TEN_ALIASES = ['hovaten', 'hoten', 'fullname'];
  private readonly EMAIL_ALIASES = ['email', 'thudientu', 'mail'];

  /**
   * Parses an uploaded file Buffer (.xlsx or .csv) and returns classified student rows.
   */
  async parseStudentFile(buffer: Buffer): Promise<ParseResult> {
    if (!buffer || buffer.length < 4) {
      throw new BadRequestException(
        'Dữ liệu file tải lên không hợp lệ hoặc rỗng.',
      );
    }

    // 1. Inspect Magic Bytes
    // ZIP Header (PK\x03\x04): 0x50, 0x4B, 0x03, 0x04
    const isZip =
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04;

    // Ancient .xls OLE Compound File Header: 0xD0, 0xCF, 0x11, 0xE0
    const isAncientXls =
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0;

    if (isAncientXls) {
      throw new BadRequestException(
        'Hệ thống không hỗ trợ định dạng .xls cũ. Vui lòng mở file trong Excel và lưu lại (Save As) sang định dạng .xlsx hoặc .csv.',
      );
    }

    if (isZip) {
      return this.parseXlsxBuffer(buffer);
    }

    // Check if buffer is CSV (no NUL bytes allowed)
    for (let i = 0; i < Math.min(buffer.length, 1024); i++) {
      if (buffer[i] === 0x00) {
        throw new BadRequestException(
          'Định dạng file không hợp lệ hoặc chứa nội dung nhị phân không được hỗ trợ.',
        );
      }
    }

    return this.parseCsvBuffer(buffer);
  }

  // ── Parse XLSX ─────────────────────────────────────────────────────────────

  private async parseXlsxBuffer(buffer: Buffer): Promise<ParseResult> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(
        buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
      );
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(`ExcelJS load failed: ${errMsg}`);
      throw new BadRequestException(
        'Không thể đọc file Excel. File có thể bị hỏng hoặc có mật khẩu bảo vệ.',
      );
    }

    // Read first worksheet with data
    const worksheet =
      workbook.worksheets.find((ws) => ws.actualRowCount > 0) ||
      workbook.worksheets[0];
    if (!worksheet || worksheet.actualRowCount === 0) {
      throw new BadRequestException('File Excel không có dữ liệu.');
    }

    if (worksheet.actualRowCount > this.MAX_COARSE_ROW_LIMIT) {
      throw new BadRequestException(
        `File Excel vượt quá giới hạn hàng cho phép (tối đa ${this.MAX_COARSE_ROW_LIMIT} dòng tổng thể). Vui lòng chia nhỏ file.`,
      );
    }

    // Scan top 25 rows to identify the student table header row
    const scanLimit = Math.min(worksheet.rowCount, 25);
    let headerRowNumber = -1;
    let mssvColIndex = -1;
    let hoLotColIndex = -1;
    let tenColIndex = -1;
    let hoVaTenColIndex = -1;
    let emailColIndex = -1;

    for (let r = 1; r <= scanLimit; r++) {
      const row = worksheet.getRow(r);
      let foundMssv = -1;
      let foundHoLot = -1;
      let foundTen = -1;
      let foundHoVaTen = -1;
      let foundEmail = -1;

      const maxCol = Math.min(row.cellCount, this.MAX_COLUMN_SCAN);
      for (let c = 1; c <= maxCol; c++) {
        const cell = row.getCell(c);
        const cellText = extractCellString(cell);
        const norm = normalizeHeader(cellText);
        if (!norm) continue;

        if (this.MSSV_ALIASES.includes(norm)) foundMssv = c;
        else if (this.HO_LOT_ALIASES.includes(norm)) foundHoLot = c;
        else if (this.TEN_ALIASES.includes(norm)) foundTen = c;
        else if (this.HO_VA_TEN_ALIASES.includes(norm)) foundHoVaTen = c;
        else if (this.EMAIL_ALIASES.includes(norm)) foundEmail = c;
      }

      const hasName = (foundHoLot > 0 && foundTen > 0) || foundHoVaTen > 0;
      if (foundMssv > 0 && foundEmail > 0 && hasName) {
        headerRowNumber = r;
        mssvColIndex = foundMssv;
        hoLotColIndex = foundHoLot;
        tenColIndex = foundTen;
        hoVaTenColIndex = foundHoVaTen;
        emailColIndex = foundEmail;
        break;
      }
    }

    if (headerRowNumber === -1) {
      throw new BadRequestException(
        'Không tìm thấy dòng tiêu đề hợp lệ trong file Excel. Vui lòng đảm bảo file có các cột: Mã SV, Họ lót, Tên (hoặc Họ và tên), Email.',
      );
    }

    // Extract student rows
    const rowsRaw: Array<{
      rowNumber: number;
      rawMssv: string;
      rawHoLot: string;
      rawTen: string;
      rawHoVaTen: string;
      rawEmail: string;
    }> = [];

    const totalSheetRows = worksheet.rowCount;
    for (let r = headerRowNumber + 1; r <= totalSheetRows; r++) {
      const row = worksheet.getRow(r);
      const rawMssv = extractCellString(row.getCell(mssvColIndex));
      const rawHoLot =
        hoLotColIndex > 0 ? extractCellString(row.getCell(hoLotColIndex)) : '';
      const rawTen =
        tenColIndex > 0 ? extractCellString(row.getCell(tenColIndex)) : '';
      const rawHoVaTen =
        hoVaTenColIndex > 0
          ? extractCellString(row.getCell(hoVaTenColIndex))
          : '';
      const rawEmail = extractCellString(row.getCell(emailColIndex));

      // Skip completely empty lines
      if (!rawMssv && !rawHoLot && !rawTen && !rawHoVaTen && !rawEmail) {
        continue;
      }

      rowsRaw.push({
        rowNumber: r,
        rawMssv,
        rawHoLot,
        rawTen,
        rawHoVaTen,
        rawEmail,
      });
    }

    if (rowsRaw.length > this.MAX_STUDENT_ROWS) {
      throw new BadRequestException(
        `File vượt quá giới hạn tối đa ${this.MAX_STUDENT_ROWS} sinh viên mỗi lần import (tìm thấy ${rowsRaw.length} dòng). Vui lòng chia nhỏ file.`,
      );
    }

    return this.validateAndClassifyRows(rowsRaw);
  }

  // ── Parse CSV ──────────────────────────────────────────────────────────────

  private parseCsvBuffer(buffer: Buffer): ParseResult {
    // Check UTF-8 validity & replacement character
    const rawContent = buffer.toString('utf-8');
    if (rawContent.includes('\uFFFD')) {
      throw new BadRequestException(
        'File CSV không đúng bảng mã UTF-8 (có thể do lưu dạng ANSI trên Windows). Vui lòng lưu lại dưới dạng "CSV UTF-8 (Comma delimited) (*.csv)" hoặc sử dụng file .xlsx.',
      );
    }

    // Strip UTF-8 BOM if present
    const cleanContent =
      rawContent.charCodeAt(0) === 0xfeff ? rawContent.slice(1) : rawContent;

    // Detect delimiter among ',', ';', '\t'
    const sampleLines = cleanContent
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .slice(0, 15);
    if (sampleLines.length === 0) {
      throw new BadRequestException('File CSV không có dữ liệu.');
    }

    const delimiters = [',', ';', '\t'];
    let bestDelimiter = ',';
    let maxCount = -1;

    for (const d of delimiters) {
      let count = 0;
      for (const line of sampleLines) {
        count += line.split(d).length - 1;
      }
      if (count > maxCount) {
        maxCount = count;
        bestDelimiter = d;
      }
    }

    let records: string[][];
    try {
      records = parseCsvSync(cleanContent, {
        delimiter: bestDelimiter,
        relax_column_count: true,
        skip_empty_lines: true,
        cast: false,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.error(`CSV parse failed: ${errMsg}`);
      throw new BadRequestException(`Lỗi đọc file CSV: ${errMsg}`);
    }

    if (records.length === 0) {
      throw new BadRequestException('File CSV không có dữ liệu.');
    }

    // Scan top 25 lines for header
    const scanLimit = Math.min(records.length, 25);
    let headerRowIndex = -1;
    let mssvColIndex = -1;
    let hoLotColIndex = -1;
    let tenColIndex = -1;
    let hoVaTenColIndex = -1;
    let emailColIndex = -1;

    for (let r = 0; r < scanLimit; r++) {
      const row = records[r];
      let foundMssv = -1;
      let foundHoLot = -1;
      let foundTen = -1;
      let foundHoVaTen = -1;
      let foundEmail = -1;

      for (let c = 0; c < row.length; c++) {
        const cellText = (row[c] || '').trim();
        const norm = normalizeHeader(cellText);
        if (!norm) continue;

        if (this.MSSV_ALIASES.includes(norm)) foundMssv = c;
        else if (this.HO_LOT_ALIASES.includes(norm)) foundHoLot = c;
        else if (this.TEN_ALIASES.includes(norm)) foundTen = c;
        else if (this.HO_VA_TEN_ALIASES.includes(norm)) foundHoVaTen = c;
        else if (this.EMAIL_ALIASES.includes(norm)) foundEmail = c;
      }

      const hasName = (foundHoLot >= 0 && foundTen >= 0) || foundHoVaTen >= 0;
      if (foundMssv >= 0 && foundEmail >= 0 && hasName) {
        headerRowIndex = r;
        mssvColIndex = foundMssv;
        hoLotColIndex = foundHoLot;
        tenColIndex = foundTen;
        hoVaTenColIndex = foundHoVaTen;
        emailColIndex = foundEmail;
        break;
      }
    }

    if (headerRowIndex === -1) {
      throw new BadRequestException(
        'Không tìm thấy dòng tiêu đề hợp lệ trong file CSV. Vui lòng đảm bảo file có các cột: Mã SV, Họ lót, Tên (hoặc Họ và tên), Email.',
      );
    }

    const rowsRaw: Array<{
      rowNumber: number;
      rawMssv: string;
      rawHoLot: string;
      rawTen: string;
      rawHoVaTen: string;
      rawEmail: string;
    }> = [];

    for (let r = headerRowIndex + 1; r < records.length; r++) {
      const row = records[r];
      const rawMssv = (row[mssvColIndex] || '').trim();
      const rawHoLot =
        hoLotColIndex >= 0 ? (row[hoLotColIndex] || '').trim() : '';
      const rawTen = tenColIndex >= 0 ? (row[tenColIndex] || '').trim() : '';
      const rawHoVaTen =
        hoVaTenColIndex >= 0 ? (row[hoVaTenColIndex] || '').trim() : '';
      const rawEmail = (row[emailColIndex] || '').trim();

      if (!rawMssv && !rawHoLot && !rawTen && !rawHoVaTen && !rawEmail) {
        continue;
      }

      rowsRaw.push({
        rowNumber: r + 1, // 1-indexed line number
        rawMssv,
        rawHoLot,
        rawTen,
        rawHoVaTen,
        rawEmail,
      });
    }

    if (rowsRaw.length > this.MAX_STUDENT_ROWS) {
      throw new BadRequestException(
        `File vượt quá giới hạn tối đa ${this.MAX_STUDENT_ROWS} sinh viên mỗi lần import (tìm thấy ${rowsRaw.length} dòng). Vui lòng chia nhỏ file.`,
      );
    }

    return this.validateAndClassifyRows(rowsRaw);
  }

  // ── Common Row Validation & Normalization ──────────────────────────────────

  private validateAndClassifyRows(
    rowsRaw: Array<{
      rowNumber: number;
      rawMssv: string;
      rawHoLot: string;
      rawTen: string;
      rawHoVaTen: string;
      rawEmail: string;
    }>,
  ): ParseResult {
    const validStudents: ParsedStudentRow[] = [];
    const invalidRows: ParsedStudentRow[] = [];

    // Track internal duplicates in file
    const seenMssv = new Map<string, number>(); // mssv -> rowNumber
    const seenEmail = new Map<string, number>(); // email -> rowNumber

    const scientificRegex = /^[0-9]+(\.[0-9]+)?[eE][+-]?[0-9]+$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (const item of rowsRaw) {
      const rowNumber = item.rowNumber;
      const mssv = item.rawMssv.trim();
      const email = item.rawEmail.trim().toLowerCase();

      // Combine full name
      let fullName = '';
      if (item.rawHoLot || item.rawTen) {
        fullName = `${item.rawHoLot} ${item.rawTen}`.trim();
      } else if (item.rawHoVaTen) {
        fullName = item.rawHoVaTen.trim();
      }

      // Check: Scientific notation text trap (e.g. "2.2312E+09")
      if (scientificRegex.test(mssv)) {
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError:
            'Mã SV bị lưu dưới dạng số khoa học (scientific notation), đã mất các chữ số cuối. Vui lòng định dạng cột Mã SV thành kiểu Text/Chuỗi trong Excel.',
        });
        continue;
      }

      // Check: Missing required fields
      if (!mssv) {
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError: 'Mã SV không được để trống.',
        });
        continue;
      }

      if (!fullName) {
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError: 'Họ và tên không được để trống.',
        });
        continue;
      }

      if (!email || !emailRegex.test(email)) {
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError: 'Email không hợp lệ hoặc để trống.',
        });
        continue;
      }

      // Check: School domain validation (@eiu.edu.vn or @student.eiu.edu.vn)
      const isSchoolDomain =
        email.endsWith('@eiu.edu.vn') || email.endsWith('@student.eiu.edu.vn');
      if (!isSchoolDomain) {
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError:
            'Email sinh viên phải có đuôi trường học @eiu.edu.vn.',
        });
        continue;
      }

      // Check: Blocklist dummy sample rows (e.g. MSSV starts with 000000 or email starts with mau)
      if (mssv.startsWith('000000') || email.startsWith('mau')) {
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError:
            'Dòng dữ liệu mẫu từ file mẫu (không được nhập vào hệ thống). Vui lòng điền thông tin sinh viên thật.',
        });
        continue;
      }

      // Check: Internal file deduplication
      if (seenMssv.has(mssv)) {
        const prevRow = seenMssv.get(mssv);
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError: `Trùng lặp Mã SV '${mssv}' với dòng ${prevRow} trong file.`,
        });
        continue;
      }

      if (seenEmail.has(email)) {
        const prevRow = seenEmail.get(email);
        invalidRows.push({
          rowNumber,
          mssv,
          fullName,
          email,
          isValid: false,
          validationError: `Trùng lặp Email '${email}' với dòng ${prevRow} trong file.`,
        });
        continue;
      }

      seenMssv.set(mssv, rowNumber);
      seenEmail.set(email, rowNumber);

      validStudents.push({
        rowNumber,
        mssv,
        fullName,
        email,
        isValid: true,
      });
    }

    return {
      totalRows: rowsRaw.length,
      validStudents,
      invalidRows,
    };
  }

  // ── Generate Sample Template ───────────────────────────────────────────────

  /**
   * Generates a sample .xlsx template formatted identically to EIU's official export.
   * Uses clear dummy sample data to avoid uploading fake student accounts.
   */
  async generateSampleTemplate(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Smart Attendance System';
    workbook.created = new Date();

    const ws = workbook.addWorksheet('Danh sách sinh viên', {
      views: [{ showGridLines: true }],
    });

    // Header metadata rows 1-10
    ws.addRow([
      'Trường Đại Học Quốc Tế Miền Đông',
      '',
      '',
      '',
      '',
      '',
      'Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam',
    ]);
    ws.addRow([
      'Phòng Đào tạo Đại học',
      '',
      '',
      '',
      '',
      '',
      'Độc lập - Tự do - Hạnh phúc',
    ]);
    ws.addRow([]);
    ws.addRow(['', '', '', 'BẢNG KẾT QUẢ ĐIỂM DANH HỌC PHẦN']);
    ws.addRow(['', '', '', 'HỌC KỲ 1 - NĂM HỌC 2025 - 2026']);
    ws.addRow([]);
    ws.addRow([
      '',
      'Môn học',
      'Cấu trúc dữ liệu và giải thuật',
      '',
      'Mã học phần',
      'CSE 201',
    ]);
    ws.addRow([
      '',
      'Tên giảng viên',
      'Hà Minh Ngọc',
      '',
      'Mã giảng viên',
      'TECFT033',
    ]);
    ws.addRow(['', 'Số tín chỉ', '4', '', 'Nhóm tổ', '01']);
    ws.addRow([]);

    // Table Header Row 11
    const headerRow = ws.addRow([
      'Stt',
      'Mã SV',
      'Họ lót',
      'Tên',
      'Mã lớp',
      'Tên lớp',
      'Điện thoại',
      'Email',
    ]);

    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD97706' }, // Amber accent
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

    // Sample data rows (dummy data with dummy emails to prevent accidental upload)
    ws.addRow([
      1,
      '2200000001',
      'Nguyễn Minh',
      'Anh',
      '22BSE3101',
      'Kỹ thuật phần mềm',
      '0900000001',
      'student01.demo@eiu.edu.vn',
    ]);
    ws.addRow([
      2,
      '2300000002',
      'Trần Gia',
      'Ánh',
      '23BSE3101',
      'Kỹ thuật phần mềm',
      '0900000002',
      'student02.demo@eiu.edu.vn',
    ]);
    ws.addRow([
      3,
      '2300000003',
      'Lê Quốc',
      'Bách',
      '23BSE3101',
      'Kỹ thuật phần mềm',
      '0900000003',
      'student03.demo@eiu.edu.vn',
    ]);

    // Format column widths
    ws.columns = [
      { width: 8 }, // Stt
      { width: 16 }, // Mã SV
      { width: 22 }, // Họ lót
      { width: 14 }, // Tên
      { width: 16 }, // Mã lớp
      { width: 30 }, // Tên lớp
      { width: 16 }, // Điện thoại
      { width: 36 }, // Email
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
