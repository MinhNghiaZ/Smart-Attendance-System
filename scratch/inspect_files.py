import os
import sys
import re
import json

sys.stdout.reconfigure(encoding='utf-8')

vietnamese_diacritics = re.compile(r'[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]', re.IGNORECASE)

files_to_check = [
    'frontend/src/app/(desktop)/admin/classes/_utils/index.ts',
    'frontend/src/app/(desktop)/admin/dashboard/_components/ClassMonitorTable.tsx',
    'frontend/src/app/(desktop)/admin/subjects/_components/SemestersTable.tsx',
    'frontend/src/app/(desktop)/admin/users/_components/UserDetailPanel.tsx',
    'frontend/src/app/(desktop)/lecturer/classes/[id]/_components/AttendanceTable.tsx',
    'frontend/src/app/(desktop)/lecturer/classes/[id]/page.tsx',
    'frontend/src/app/(desktop)/lecturer/classes/_utils/index.ts',
    'frontend/src/app/(desktop)/lecturer/dashboard/_utils/index.ts',
    'frontend/src/app/(desktop)/lecturer/students/_utils/index.ts',
    'frontend/src/app/(mobile)/student/dashboard/_components/DashboardHeader.tsx',
    'frontend/src/app/(mobile)/student/dashboard/_components/LocationGuide.tsx',
    'frontend/src/app/(mobile)/student/dashboard/_utils/index.ts',
    'frontend/src/app/(mobile)/student/history/_components/AttendanceSummary.tsx',
    'frontend/src/app/(mobile)/student/history/_utils/index.ts',
    'frontend/src/app/(mobile)/student/face-register/_components/CameraFrame.tsx',
    'frontend/src/app/(mobile)/student/face-register/_hooks/index.ts',
    'frontend/src/app/(mobile)/student/checkin/[session_id]/_components/FaceVerifyStep.tsx',
    'frontend/src/app/(mobile)/student/checkin/[session_id]/_components/CheckinResult.tsx',
    'frontend/src/app/(mobile)/student/checkin/[session_id]/_components/SubmittingStep.tsx',
    'frontend/src/app/(mobile)/student/checkin/[session_id]/_utils/cameraErrors.ts',
    'frontend/src/app/(mobile)/student/_utils/cameraErrors.ts',
    'frontend/src/app/unauthorized/page.tsx',
    'frontend/src/app/not-found.tsx',
    'frontend/src/app/global-error.tsx',
    'frontend/src/app/(mobile)/student/error.tsx',
    'frontend/src/lib/errors.ts',
    'frontend/src/lib/validators.ts'
]

for filepath in files_to_check:
    if not os.path.exists(filepath):
        print(f"NOT FOUND: {filepath}")
        continue
    print(f"\n========================================================")
    print(f"FILE: {filepath}")
    print(f"========================================================")
    with open(filepath, 'r', encoding='utf-8') as f:
        lines = f.readlines()
    for i, l in enumerate(lines, 1):
        stripped = l.strip()
        if vietnamese_diacritics.search(stripped) and not stripped.startswith('//') and not stripped.startswith('/*') and not stripped.startswith('*'):
            print(f"  Line {i:3d}: {stripped}")
