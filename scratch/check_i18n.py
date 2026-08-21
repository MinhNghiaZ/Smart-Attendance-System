import os
import sys
import re
import json

sys.stdout.reconfigure(encoding='utf-8')

with open('frontend/src/locales/vi/common.json', 'r', encoding='utf-8') as f:
    vi = json.load(f)

with open('frontend/src/locales/en/common.json', 'r', encoding='utf-8') as f:
    en = json.load(f)

t_call_pattern = re.compile(r"""\bt\(\s*['"]([^'"]+)['"]""")
use_translations_pattern = re.compile(r"""useTranslations\(\s*['"]([^'"]+)['"]\s*\)""")

def get_nested(d, path):
    parts = path.split('.')
    cur = d
    for p in parts:
        if isinstance(cur, dict) and p in cur:
            cur = cur[p]
        else:
            return None
    return cur

missing_keys = []

for root, dirs, files in os.walk('frontend/src'):
    if 'locales' in root:
        continue
    for file in files:
        if file.endswith(('.tsx', '.ts')):
            filepath = os.path.join(root, file)
            with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
                content = f.read()

            ns_matches = list(use_translations_pattern.finditer(content))
            namespaces = [m.group(1) for m in ns_matches] if ns_matches else []

            for t_match in t_call_pattern.finditer(content):
                key = t_match.group(1)
                found_en = False
                found_vi = False

                if get_nested(en, key) is not None:
                    found_en = True
                if get_nested(vi, key) is not None:
                    found_vi = True

                for ns in namespaces:
                    full_key = f"{ns}.{key}"
                    if get_nested(en, full_key) is not None:
                        found_en = True
                    if get_nested(vi, full_key) is not None:
                        found_vi = True

                if not found_en or not found_vi:
                    missing_keys.append((filepath, key, namespaces, found_en, found_vi))

print(f"Total missing key references: {len(missing_keys)}")
seen = set()
for item in missing_keys:
    k_id = (item[0], item[1])
    if k_id not in seen:
        seen.add(k_id)
        print(f"File: {item[0]}\n  Key: {item[1]}\n  Namespaces: {item[2]}\n  in_EN: {item[3]}, in_VI: {item[4]}")
