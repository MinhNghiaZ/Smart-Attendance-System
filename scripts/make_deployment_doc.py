import os
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

def set_cell_background(cell, hex_color):
    tcPr = cell._element.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._element.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)

def set_cell_border(cell, **kwargs):
    tcPr = cell._element.get_or_add_tcPr()
    tcBorders = parse_xml(f'<w:tcBorders {nsdecls("w")}/>')
    for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        edge_data = kwargs.get(edge)
        if edge_data:
            tag = (
                f'<w:{edge} {nsdecls("w")} '
                f'w:val="{edge_data.get("val", "single")}" '
                f'w:sz="{edge_data.get("sz", 4)}" '
                f'w:space="0" '
                f'w:color="{edge_data.get("color", "auto")}"/>'
            )
            tcBorders.append(parse_xml(tag))
        else:
            tag = f'<w:{edge} {nsdecls("w")} w:val="none"/>'
            tcBorders.append(parse_xml(tag))
    tcPr.append(tcBorders)

def add_callout(doc, text, title="LƯU Ý KỸ THUẬT", box_type="info"):
    border_color = "1E3A8A" if box_type == "info" else ("DC2626" if box_type == "danger" else "D97706")
    bg_color = "F1F5F9" if box_type == "info" else ("FEF2F2" if box_type == "danger" else "FFFBEB")
    title_color = RGBColor(30, 58, 138) if box_type == "info" else (RGBColor(220, 38, 38) if box_type == "danger" else RGBColor(180, 83, 9))
    
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(6.8)
    
    cell = table.cell(0, 0)
    set_cell_background(cell, bg_color)
    set_cell_margins(cell, top=120, bottom=120, left=160, right=160)
    set_cell_border(cell, 
                    left=dict(val='single', sz=20, color=border_color),
                    top=dict(val='none'), bottom=dict(val='none'), right=dict(val='none'))
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    run_title = p.add_run(f"⚡ {title}")
    run_title.bold = True
    run_title.font.name = 'Consolas'
    run_title.font.size = Pt(10)
    run_title.font.color.rgb = title_color
    
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_before = Pt(0)
    p2.paragraph_format.space_after = Pt(0)
    run_text = p2.add_run(text)
    run_text.font.name = 'Calibri'
    run_text.font.size = Pt(9.5)
    run_text.font.color.rgb = RGBColor(30, 41, 59)

def add_code_block(doc, code_str):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    table.columns[0].width = Inches(6.8)
    
    cell = table.cell(0, 0)
    set_cell_background(cell, "0F172A")
    set_cell_margins(cell, top=100, bottom=100, left=140, right=140)
    set_cell_border(cell, 
                    left=dict(val='single', sz=6, color='334155'),
                    right=dict(val='single', sz=6, color='334155'),
                    top=dict(val='single', sz=6, color='334155'),
                    bottom=dict(val='single', sz=6, color='334155'))
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(code_str)
    run.font.name = 'Consolas'
    run.font.size = Pt(9)
    run.font.color.rgb = RGBColor(226, 232, 240)

def style_heading_1(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.bold = True
    run.font.name = 'Calibri'
    run.font.size = Pt(13)
    run.font.color.rgb = RGBColor(15, 23, 42)
    return p

def style_heading_2(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.bold = True
    run.font.name = 'Calibri'
    run.font.size = Pt(11)
    run.font.color.rgb = RGBColor(30, 58, 138)
    return p

def add_body_p(doc, text, bold_prefix=None, space_after=3):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        r_pre = p.add_run(bold_prefix)
        r_pre.bold = True
        r_pre.font.name = 'Calibri'
        r_pre.font.size = Pt(10)
        r_pre.font.color.rgb = RGBColor(15, 23, 42)
    r_text = p.add_run(text)
    r_text.font.name = 'Calibri'
    r_text.font.size = Pt(10)
    r_text.font.color.rgb = RGBColor(51, 65, 85)
    return p

def add_bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        r_pre = p.add_run(bold_prefix)
        r_pre.bold = True
        r_pre.font.name = 'Calibri'
        r_pre.font.size = Pt(9.5)
        r_pre.font.color.rgb = RGBColor(15, 23, 42)
    r_text = p.add_run(text)
    r_text.font.name = 'Calibri'
    r_text.font.size = Pt(9.5)
    r_text.font.color.rgb = RGBColor(51, 65, 85)
    return p

def create_styled_table(doc, headers, data, col_widths):
    table = doc.add_table(rows=len(data) + 1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    
    hdr_cells = table.rows[0].cells
    for i, title in enumerate(headers):
        hdr_cells[i].width = col_widths[i]
        set_cell_background(hdr_cells[i], "1E293B") # Slate 800
        set_cell_margins(hdr_cells[i], top=90, bottom=90, left=110, right=110)
        set_cell_border(hdr_cells[i], bottom=dict(val='single', sz=8, color='0F172A'))
        p = hdr_cells[i].paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        run = p.add_run(title)
        run.bold = True
        run.font.name = 'Calibri'
        run.font.size = Pt(9.5)
        run.font.color.rgb = RGBColor(255, 255, 255)
    
    for r_idx, row_data in enumerate(data):
        row_cells = table.rows[r_idx + 1].cells
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row_data):
            row_cells[c_idx].width = col_widths[c_idx]
            set_cell_background(row_cells[c_idx], bg)
            set_cell_margins(row_cells[c_idx], top=70, bottom=70, left=110, right=110)
            set_cell_border(row_cells[c_idx], bottom=dict(val='single', sz=4, color='E2E8F0'))
            p = row_cells[c_idx].paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            run = p.add_run(str(val))
            run.font.name = 'Consolas' if c_idx == 0 or 'http' in str(val) or 'env' in str(val) else 'Calibri'
            run.font.size = Pt(9)
            run.font.color.rgb = RGBColor(30, 41, 59)
            
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return table

def generate_document(output_path):
    doc = Document()
    
    # Page Margins
    for section in doc.sections:
        section.top_margin = Inches(0.65)
        section.bottom_margin = Inches(0.65)
        section.left_margin = Inches(0.75)
        section.right_margin = Inches(0.75)
        
        # Header / Footer
        header = section.header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hrun = hp.add_run("SMART ATTENDANCE SYSTEM — PRODUCTION DEPLOYMENT RUNBOOK")
        hrun.font.name = 'Consolas'
        hrun.font.size = Pt(8)
        hrun.font.color.rgb = RGBColor(148, 163, 184)
        
        footer = section.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        frun = fp.add_run("Tài liệu kỹ thuật bàn giao triển khai — EIU Capstone Project")
        frun.font.name = 'Calibri'
        frun.font.size = Pt(8.5)
        frun.font.color.rgb = RGBColor(148, 163, 184)

    # ─────────────────────────────────────────────────────────────────────────
    # DOCUMENT TITLE BLOCK
    # ─────────────────────────────────────────────────────────────────────────
    title_p = doc.add_paragraph()
    title_p.paragraph_format.space_before = Pt(4)
    title_p.paragraph_format.space_after = Pt(2)
    trun = title_p.add_run("SMART ATTENDANCE SYSTEM — TECHNICAL RUNBOOK")
    trun.bold = True
    trun.font.name = 'Calibri'
    trun.font.size = Pt(17)
    trun.font.color.rgb = RGBColor(15, 23, 42)

    sub_p = doc.add_paragraph()
    sub_p.paragraph_format.space_before = Pt(0)
    sub_p.paragraph_format.space_after = Pt(12)
    srun = sub_p.add_run("Bản đặc tả kỹ thuật bàn giao & hướng dẫn triển khai Production (Docker Compose / Nginx / Cloudflare)\nNhóm SV: Trần Minh Nghĩa, Đỗ Nguyễn Quang Hùng, Trịnh Nguyễn Huy Hoàng | GVHD: ThS. Hà Minh Ngọc (EIU)")
    srun.font.name = 'Calibri'
    srun.font.size = Pt(9.5)
    srun.font.color.rgb = RGBColor(100, 116, 139)

    # ─────────────────────────────────────────────────────────────────────────
    # SECTION 1: ARCHITECTURE & PORT MATRIX
    # ─────────────────────────────────────────────────────────────────────────
    style_heading_1(doc, "1. Architecture Specs & Port Mapping (Bản Đồ Cổng)")
    add_body_p(doc, "Toàn bộ hệ thống chạy khép kín trong Docker bridge network (internal-net). Áp dụng kiến trúc Single-Origin: Client trình duyệt chỉ kết nối duy nhất vào Frontend (Port 3000), Next.js proxy ngầm /api sang Backend. Các cổng nội bộ không cần public ra ngoài.")

    port_headers = ["Service Container", "Stack / Công nghệ", "Cổng nội bộ", "Publish ra ngoài", "Vai trò"]
    port_data = [
        ["attendance-frontend", "Next.js 16 (Standalone)", "3000", "0.0.0.0:3000", "PWA Mobile (SV) + Web Admin/Giảng viên (Entrypoint duy nhất)"],
        ["attendance-backend", "NestJS 11 + Prisma 7", "3001", "3001:3001 (Internal)", "Core API Gateway, RBAC, PostGIS, BullMQ Producer/Worker"],
        ["smart-attendance-ai", "FastAPI + ONNX Runtime", "8000", "8000:8000 (Internal)", "InsightFace ArcFace 512D + MiniFASNetV2 + Mask/Glasses Detector"],
        ["vector-geo-db", "PostgreSQL 18 + PostGIS 3.6 + pgvector 0.8.3", "5432", "5432:5432 (Internal)", "Lưu trữ UUIDv7, PostGIS ST_DWithin, Vector Cosine (<=>)"],
        ["attendance-redis", "Redis 7 (Alpine)", "6379", "6379:6379 (Internal)", "BullMQ Jobs buffer, JWT blacklist, SSE Pub/Sub realtime"],
    ]
    create_styled_table(doc, port_headers, port_data, [Inches(1.8), Inches(1.8), Inches(0.9), Inches(1.1), Inches(1.4)])

    # ─────────────────────────────────────────────────────────────────────────
    # SECTION 2: QUICK DEPLOYMENT COMMANDS
    # ─────────────────────────────────────────────────────────────────────────
    style_heading_1(doc, "2. Quick Start Deployment (Quy Trình Triển Khai 1 Bước)")
    add_body_p(doc, "Mã nguồn gửi kèm đã dọn sạch node_modules/ và cache build. Chỉ cần đặt đúng 2 file .env và chạy:")

    add_code_block(doc, 
"""# 1. Di chuyển vào thư mục dự án
cd /opt/smart-attendance-system

# 2. Build và khởi động toàn bộ 5 container ở chế độ background:
docker compose up --build -d

# 3. Kiểm tra trạng thái sức khỏe (tất cả containers đều healthy/up):
docker compose ps""")

    add_body_p(doc, "Cơ chế tự động hóa trong Docker Entrypoint:", bold_prefix="Cơ chế Boot tự động: ")
    add_bullet(doc, "Tự động chạy prisma migrate deploy áp dụng schema PostgreSQL 18.", "• Database Migration: ")
    add_bullet(doc, "Script kiểm tra SELECT COUNT(*) FROM \"user\". Nếu DB trống, tự động chạy seed khởi tạo tài khoản mẫu và phòng học.", "• Idempotent Seed: ")
    add_bullet(doc, "admin (Quản trị viên) | lecturer1 (Giảng viên) | student1 (Sinh viên). Mật khẩu mặc định: SeedPass@2025 (yêu cầu đổi sau khi login).", "• Tài khoản khởi tạo: ")

    # ─────────────────────────────────────────────────────────────────────────
    # SECTION 3: PRODUCTION ENVIRONMENT CONFIGURATION
    # ─────────────────────────────────────────────────────────────────────────
    style_heading_1(doc, "3. Cấu Hình Biến Môi Trường (.env) Cho Production")
    add_body_p(doc, "Hệ thống sử dụng đúng 2 file .env. Điền các giá trị production an toàn:")

    style_heading_2(doc, "3.1. File backend/.env (Core Secrets & Database)")
    add_code_block(doc, 
"""PORT=3001
NODE_ENV=production

# Database & Cache (Khớp với mật khẩu trong docker-compose.yml)
POSTGRES_USER=admin
POSTGRES_PASSWORD=DatMatKhauDBManhTaiDay2026!
POSTGRES_DB=smart_attendance_db
DATABASE_URL=postgresql://admin:DatMatKhauDBManhTaiDay2026!@db:5432/smart_attendance_db

REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=DatMatKhauRedisTaiDay2026!

# JWT Secrets (Bắt buộc >= 32 chars, 2 chuỗi phải khác nhau hoàn toàn)
JWT_SECRET=sinh_chuoi_hex_ngau_nhien_64_bytes_cho_access_token
JWT_REFRESH_SECRET=sinh_chuoi_hex_ngau_nhien_64_bytes_cho_refresh_token
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# CORS Origin: Domain chính thức truy cập qua Cloudflare (có https://)
ALLOWED_ORIGIN=https://attendance.eiu.edu.vn

# AI Service Docker network
AI_SERVICE_URL=http://ai-service:8000
AI_SERVICE_TIMEOUT_MS=5000

# Sinh trắc học: Khóa AES-256-GCM (Bắt buộc đúng 64 hex chars = 32 bytes)
BIOMETRIC_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef

# Khóa ma trận trực giao 512x512 bảo vệ vector khuôn mặt (Tối thiểu 32 chars)
EMBEDDING_TRANSFORM_SECRET=passphrase_ma_tran_truc_giao_khuon_mat_eiu_2026

# Storage paths trong container
BIOMETRIC_STORAGE_PATH=/app/storage/biometrics
ATTENDANCE_STORAGE_PATH=/app/storage/attendance""")

    add_body_p(doc, "Lệnh tạo chuỗi ngẫu nhiên nhanh trên Linux/Node:", bold_prefix="Tip sinh khóa: ")
    add_bullet(doc, "node -e \"console.log(require('crypto').randomBytes(64).toString('hex'))\"", "JWT Secrets: ")
    add_bullet(doc, "node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"", "AES-256 Key: ")

    style_heading_2(doc, "3.2. File frontend/.env (Reverse Proxy Client)")
    add_code_block(doc, 
"""BACKEND_URL=http://backend:3001
NEXT_PUBLIC_API_URL=/api
NEXT_PUBLIC_REALTIME_MODE=real
NEXT_PUBLIC_GOOGLE_CLIENT_ID="" """)

    add_callout(doc, 
                "CẢNH BÁO TOÀN VẸN: Tuyệt đối không thay đổi BIOMETRIC_ENCRYPTION_KEY và EMBEDDING_TRANSFORM_SECRET sau khi sinh viên đã đăng ký mặt. Nếu thay đổi, toàn bộ file ảnh .enc và vector 512D cũ sẽ không giải mã được.", 
                title="DATA IMMUTABILITY WARNING", 
                box_type="danger")

    # ─────────────────────────────────────────────────────────────────────────
    # SECTION 4: NGINX & CLOUDFLARE PRODUCTION CONFIGURATION
    # ─────────────────────────────────────────────────────────────────────────
    style_heading_1(doc, "4. Cấu Hình Nginx Reverse Proxy Phía Sau Cloudflare")
    add_body_p(doc, "Đây là phần trọng tâm nhất để tránh lỗi mạng và giao diện khi chạy qua Cloudflare:")

    add_bullet(doc, "Trình duyệt Safari/Chrome mobile chặn Camera và GPS nếu không có HTTPS. Cloudflare SSL giải quyết vấn đề này.", "1. SSL/HTTPS: ")
    add_bullet(doc, "Nginx mặc định chỉ cho upload 1MB (gây lỗi 413 Payload Too Large khi upload ảnh khuôn mặt hoặc bằng chứng khiếu nại). Cần: client_max_body_size 10M;", "2. Max Body Size: ")
    add_bullet(doc, "Tầng 1 hệ thống kiểm tra IP sinh viên so với dải mạng trường (allowed_network). Phải cấu hình real_ip_header CF-Connecting-IP để Backend nhận đúng IP client thực, không phải IP proxy của Cloudflare.", "3. Cloudflare Real IP: ")
    add_bullet(doc, "Điểm danh realtime dùng Server-Sent Events (SSE). Nginx bắt buộc phải tắt proxy_buffering để không làm nghẽn stream.", "4. SSE Streaming: ")

    style_heading_2(doc, "Nginx Virtual Host Production Config mẫu (/etc/nginx/sites-available/attendance.conf)")
    add_code_block(doc, 
"""server {
    listen 80;
    server_name attendance.eiu.edu.vn;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name attendance.eiu.edu.vn;

    ssl_certificate     /etc/ssl/certs/attendance_eiu.crt;
    ssl_certificate_key /etc/ssl/private/attendance_eiu.key;

    # [1] Hỗ trợ upload ảnh sinh trắc học tối đa 10MB
    client_max_body_size 10M;

    # [2] Bóc tách IP gốc của Client từ Cloudflare
    set_real_ip_from 173.245.48.0/20;
    set_real_ip_from 103.21.244.0/22;
    set_real_ip_from 103.22.200.0/22;
    set_real_ip_from 103.31.4.0/22;
    set_real_ip_from 141.101.64.0/18;
    set_real_ip_from 108.162.192.0/18;
    set_real_ip_from 190.93.240.0/20;
    set_real_ip_from 188.114.96.0/20;
    set_real_ip_from 197.234.240.0/22;
    set_real_ip_from 198.41.128.0/17;
    set_real_ip_from 162.158.0.0/15;
    set_real_ip_from 104.16.0.0/13;
    set_real_ip_from 104.24.0.0/14;
    set_real_ip_from 172.64.0.0/13;
    set_real_ip_from 131.0.72.0/22;
    real_ip_header CF-Connecting-IP;

    location / {
        # Proxy duy nhất vào Frontend Container (Next.js Standalone)
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # [3] Tắt buffer cho luồng Server-Sent Events (SSE Realtime Check-in)
        proxy_buffering off;
        proxy_cache off;
        proxy_set_header Connection '';
        chunked_transfer_encoding off;

        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}""")

    # ─────────────────────────────────────────────────────────────────────────
    # SECTION 5: MODEL WEIGHTS & PERSISTENCE
    # ─────────────────────────────────────────────────────────────────────────
    style_heading_1(doc, "5. AI Model Weights & Quản Lý Dữ Liệu (Data Persistence)")

    style_heading_2(doc, "5.1. Model Weights AI Service")
    add_bullet(doc, "Đã có sẵn trong repo tại ai-service/models/ (MiniFASNetV2.onnx ~1.7MB và mask_detector.onnx ~9.5MB).", "• Local Models: ")
    add_bullet(doc, "Tự động tải buffalo_l (~300MB) về named volume insightface-models ở lần boot đầu tiên nếu server có Internet.", "• InsightFace buffalo_l: ")
    add_bullet(doc, "Copy thư mục buffalo_l vào volume docker qua lệnh: docker cp ./buffalo_l smart-attendance-ai:/root/.insightface/models/", "• Nếu Server Offline (Không có Internet): ")

    style_heading_2(doc, "5.2. Sao lưu định kỳ (Backup Commands)")
    add_code_block(doc, 
"""# Dump DB Postgres 18:
docker exec -t vector-geo-db pg_dump -U admin -d smart_attendance_db -F c -b -v -f /tmp/backup.dump
docker cp vector-geo-db:/tmp/backup.dump ./backup_$(date +%F).dump

# Backup thư mục ảnh mã hóa AES-256:
docker cp attendance-backend:/app/storage ./storage_backup_$(date +%F)""")

    style_heading_2(doc, "5.3. Logs & Troubleshooting")
    add_code_block(doc, 
"""# Xem log real-time theo service:
docker compose logs -f backend
docker compose logs -f ai-service
docker compose logs -f frontend

# Khởi động lại service lẻ:
docker compose restart backend""")

    doc.save(output_path)
    print(f"Document saved successfully to {output_path}")

if __name__ == '__main__':
    out_dir = r"d:\Smart-Attendance-System\docs\deployment"
    os.makedirs(out_dir, exist_ok=True)
    out_file = os.path.join(out_dir, "HUONG_DAN_TRIEN_KHAI_SERVER_TRUONG.docx")
    generate_document(out_file)
    
    root_file = r"d:\Smart-Attendance-System\HUONG_DAN_TRIEN_KHAI_HE_THONG_DIEM_DANH_EIU.docx"
    import shutil
    shutil.copyfile(out_file, root_file)
    print(f"Copied to {root_file}")
