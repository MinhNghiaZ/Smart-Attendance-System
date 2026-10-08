import { BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import {
  ExcelStudentParserService,
  normalizeHeader,
} from './excel-student-parser.service';

describe('ExcelStudentParserService', () => {
  let service: ExcelStudentParserService;

  beforeEach(() => {
    service = new ExcelStudentParserService();
  });

  describe('normalizeHeader', () => {
    it('normalizes Vietnamese headers removing accents and punctuation', () => {
      expect(normalizeHeader('Mã SV')).toBe('masv');
      expect(normalizeHeader('Họ lót')).toBe('holot');
      expect(normalizeHeader('Tên')).toBe('ten');
      expect(normalizeHeader('Tên lớp')).toBe('tenlop');
      expect(normalizeHeader('ĐIỆN THOẠI')).toBe('dienthoai');
      expect(normalizeHeader('Họ và tên')).toBe('hovaten');
      expect(normalizeHeader('Email')).toBe('email');
    });

    it('distinguishes between "Tên" and "Tên lớp"', () => {
      expect(normalizeHeader('Tên')).toBe('ten');
      expect(normalizeHeader('Tên lớp')).toBe('tenlop');
      expect(normalizeHeader('Tên')).not.toBe(normalizeHeader('Tên lớp'));
    });
  });

  describe('Magic Bytes & File Type Validation', () => {
    it('rejects ancient .xls binary files with 400', async () => {
      const xlsBuffer = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0x00, 0x00]);
      await expect(service.parseStudentFile(xlsBuffer)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.parseStudentFile(xlsBuffer)).rejects.toThrow(
        /không hỗ trợ định dạng \.xls/,
      );
    });

    it('rejects binary file containing NUL bytes when not XLSX', async () => {
      const badBuffer = Buffer.from([0x01, 0x02, 0x00, 0x04, 0x05]);
      await expect(service.parseStudentFile(badBuffer)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects empty or too small buffer', async () => {
      const tinyBuffer = Buffer.from([0x01, 0x02]);
      await expect(service.parseStudentFile(tinyBuffer)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('parseXlsxBuffer', () => {
    it('parses valid XLSX workbook with EIU multi-row header format', async () => {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Sheet1');
      // 10 administrative rows
      for (let i = 1; i <= 10; i++) {
        ws.addRow(['Admin header text', '', '']);
      }
      // Row 11 Header
      ws.addRow([
        'Stt',
        'Mã SV',
        'Họ lót',
        'Tên',
        'Mã lớp',
        'Tên lớp',
        'Điện thoại',
        'Email',
      ]);
      // Row 12, 13 Data
      ws.addRow([
        1,
        '2200000001',
        'Nguyễn Minh',
        'Anh',
        '22BSE3101',
        'KTPM',
        '0900000001',
        'student01.demo@eiu.edu.vn',
      ]);
      ws.addRow([
        2,
        '2300000002',
        'Trần Gia',
        'Ánh',
        '23BSE3101',
        'KTPM',
        '0900000002',
        'student02.demo@eiu.edu.vn',
      ]);

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      const result = await service.parseStudentFile(buffer);

      expect(result.totalRows).toBe(2);
      expect(result.validStudents.length).toBe(2);
      expect(result.invalidRows.length).toBe(0);
      expect(result.validStudents[0].mssv).toBe('2200000001');
      expect(result.validStudents[0].fullName).toBe('Nguyễn Minh Anh');
      expect(result.validStudents[0].email).toBe(
        'student01.demo@eiu.edu.vn',
      );
    });

    it('handles numeric MSSV and hyperlink email in Excel cells', async () => {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Sheet1');
      ws.addRow(['Mã SV', 'Họ lót', 'Tên', 'Email']);
      // Numeric cell for MSSV, Hyperlink object for Email
      ws.addRow([
        2200000001,
        'Nguyễn Minh',
        'Anh',
        { text: 'STUDENT01.DEMO@EIU.EDU.VN', hyperlink: 'mailto:...' },
      ]);

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      const result = await service.parseStudentFile(buffer);

      expect(result.validStudents.length).toBe(1);
      expect(result.validStudents[0].mssv).toBe('2200000001');
      // Lowercased email
      expect(result.validStudents[0].email).toBe(
        'student01.demo@eiu.edu.vn',
      );
    });

    it('marks row as failed if MSSV is text in scientific notation format (lossy)', async () => {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Sheet1');
      ws.addRow(['Mã SV', 'Họ lót', 'Tên', 'Email']);
      ws.addRow(['2.2312E+09', 'Nguyễn', 'Văn A', 'a.nguyen@eiu.edu.vn']);

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      const result = await service.parseStudentFile(buffer);

      expect(result.totalRows).toBe(1);
      expect(result.validStudents.length).toBe(0);
      expect(result.invalidRows.length).toBe(1);
      expect(result.invalidRows[0].validationError).toMatch(/số khoa học/);
    });

    it('rejects email not in school domain', async () => {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Sheet1');
      ws.addRow(['Mã SV', 'Họ và tên', 'Email']);
      ws.addRow(['2200000001', 'Nguyễn Minh Anh', 'someone@gmail.com']);

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      const result = await service.parseStudentFile(buffer);

      expect(result.invalidRows.length).toBe(1);
      expect(result.invalidRows[0].validationError).toMatch(/@eiu\.edu\.vn/);
    });

    it('detects internal duplicates in same file', async () => {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Sheet1');
      ws.addRow(['Mã SV', 'Họ và tên', 'Email']);
      ws.addRow([
        '2200000001',
        'Nguyễn Minh Anh',
        'student01.demo@eiu.edu.vn',
      ]);
      ws.addRow([
        '2200000001',
        'Nguyễn Minh Anh Trùng',
        'other.email@eiu.edu.vn',
      ]); // duplicate MSSV

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      const result = await service.parseStudentFile(buffer);

      expect(result.totalRows).toBe(2);
      expect(result.validStudents.length).toBe(1);
      expect(result.invalidRows.length).toBe(1);
      expect(result.invalidRows[0].validationError).toMatch(/Trùng lặp Mã SV/);
    });

    it('throws BadRequestException if student rows exceed 500', async () => {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Sheet1');
      ws.addRow(['Mã SV', 'Họ và tên', 'Email']);
      for (let i = 1; i <= 501; i++) {
        ws.addRow([`2231200${i}`, `Sinh Viên ${i}`, `sv${i}@eiu.edu.vn`]);
      }

      const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
      await expect(service.parseStudentFile(buffer)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.parseStudentFile(buffer)).rejects.toThrow(
        /vượt quá giới hạn tối đa 500/,
      );
    });
  });

  describe('parseCsvBuffer', () => {
    it('parses valid CSV with comma delimiter', async () => {
      const csv = `Mã SV,Họ lót,Tên,Email\n2200000001,Nguyễn Minh,Anh,student01.demo@eiu.edu.vn`;
      const buffer = Buffer.from(csv, 'utf-8');
      const result = await service.parseStudentFile(buffer);

      expect(result.totalRows).toBe(1);
      expect(result.validStudents.length).toBe(1);
      expect(result.validStudents[0].mssv).toBe('2200000001');
    });

    it('parses CSV with semicolon delimiter (Windows Vietnamese export)', async () => {
      const csv = `Mã SV;Họ lót;Tên;Email\n2200000001;Nguyễn Minh;Anh;student01.demo@eiu.edu.vn`;
      const buffer = Buffer.from(csv, 'utf-8');
      const result = await service.parseStudentFile(buffer);

      expect(result.totalRows).toBe(1);
      expect(result.validStudents.length).toBe(1);
      expect(result.validStudents[0].fullName).toBe('Nguyễn Minh Anh');
    });

    it('handles UTF-8 BOM correctly', async () => {
      const csv = `\uFEFFMã SV,Họ và tên,Email\n2200000001,Nguyễn Minh Anh,student01.demo@eiu.edu.vn`;
      const buffer = Buffer.from(csv, 'utf-8');
      const result = await service.parseStudentFile(buffer);

      expect(result.validStudents.length).toBe(1);
      expect(result.validStudents[0].mssv).toBe('2200000001');
    });
  });

  describe('generateSampleTemplate', () => {
    it('generates a valid XLSX buffer with EIU format headers and sample rows', async () => {
      const buffer = await service.generateSampleTemplate();
      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(1000);

      // Verify template can be loaded and read
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(
        buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
      );
      const ws = workbook.worksheets[0];
      expect(ws).toBeDefined();
      expect(ws.rowCount).toBeGreaterThanOrEqual(14);
      // Row 11 has header
      const headerRow = ws.getRow(11);
      expect(headerRow.getCell(2).value).toBe('Mã SV');
      expect(headerRow.getCell(8).value).toBe('Email');
    });
  });
});
