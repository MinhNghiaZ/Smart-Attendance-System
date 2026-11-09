"""Create/synchronize the local service key without printing it or rotating existing keys."""
from pathlib import Path
import re
import secrets

ROOT = Path(__file__).resolve().parent.parent
FILES = [ROOT / 'backend' / '.env', ROOT / 'ai-service' / '.env']
PATTERN = re.compile(r'^AI_SERVICE_API_KEY=.*$', re.MULTILINE)


def main():
    if not FILES[0].exists():
        raise SystemExit('Create backend/.env from backend/.env.example first.')
    texts = [p.read_text(encoding='utf-8') if p.exists() else '' for p in FILES]
    keys = []
    for text in texts:
        matches = PATTERN.findall(text)
        if len(matches) > 1:
            raise SystemExit('Duplicate AI_SERVICE_API_KEY entries; resolve them before setup.')
        value = matches[0].split('=', 1)[1].strip().strip('\"\'') if matches else ''
        if value:
            if len(value) < 32 or not value.isascii() or any(c.isspace() for c in value):
                raise SystemExit('Existing AI_SERVICE_API_KEY is invalid; expected 32+ non-whitespace ASCII characters.')
            keys.append(value)
    if len(set(keys)) > 1:
        raise SystemExit('Existing service keys differ. Resolve explicitly; no files changed.')
    key = keys[0] if keys else secrets.token_hex(32)
    for path, text in zip(FILES, texts):
        line = 'AI_SERVICE_API_KEY=' + key
        updated = PATTERN.sub(lambda _: line, text) if PATTERN.search(text) else text.rstrip('\n') + '\n' + line + '\n'
        if updated != text:
            path.write_text(updated, encoding='utf-8')
    print('Local backend/AI keys synchronized. Secret values were not printed.')


if __name__ == '__main__':
    main()
