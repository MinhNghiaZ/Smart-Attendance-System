import json
import sys

sys.stdout.reconfigure(encoding='utf-8')

with open('frontend/src/locales/vi/common.json', 'r', encoding='utf-8') as f:
    vi = json.load(f)

with open('frontend/src/locales/en/common.json', 'r', encoding='utf-8') as f:
    en = json.load(f)

def flatten(d, prefix=''):
    items = {}
    for k, v in d.items():
        curr = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            items.update(flatten(v, curr))
        else:
            items[curr] = v
    return items

vi_flat = flatten(vi)
en_flat = flatten(en)

print(f"Total VI keys: {len(vi_flat)}")
print(f"Total EN keys: {len(en_flat)}")

missing_in_en = sorted(list(set(vi_flat.keys()) - set(en_flat.keys())))
missing_in_vi = sorted(list(set(en_flat.keys()) - set(vi_flat.keys())))

print(f"\nKeys in VI but not in EN ({len(missing_in_en)}):")
for k in missing_in_en:
    print(f"  {k}: {vi_flat[k]}")

print(f"\nKeys in EN but not in VI ({len(missing_in_vi)}):")
for k in missing_in_vi:
    print(f"  {k}: {en_flat[k]}")
