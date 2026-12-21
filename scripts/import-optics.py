"""Reduce the pinned public optical inspection recording to display-only counts.

Usage: python3 scripts/import-optics.py /path/to/foundry_optics.json
The original archive remains outside the site and is never served.
"""
from hashlib import sha256
import json
from pathlib import Path
import sys

REV = '11295fd80ad61cb4b5f39b84a1b80f3fba6132f5'
SHA = '7fe6286464ecf848f23d4b81e3a39ecadffc300aae7b31ceff8a5b84c9ed9661'
MODELS = ['rgb_imager', 'absorbance_reader', 'plate_shaker']
ROOT = Path(__file__).resolve().parents[1]


def project(raw):
    if sha256(raw).hexdigest() != SHA:
        raise ValueError('Expected pinned LabDojo optical recording')
    data = json.loads(raw)
    if set(data['stations']) != set(MODELS) or data['provenance'] != 'recorded':
        raise ValueError('Unexpected station set or source')
    catalog = json.loads((ROOT/'assets/instruments/catalog.json').read_text())
    ids = {i['ref']: i['id'] for i in catalog['items']}
    stations = [dict(ref=key, model=ids[key]) for key in MODELS]
    frames = []
    duration = data['duration_s']
    for i in range(12):
        lo, hi = (duration * n/12 for n in (i, i+1))
        frame = {'window': i+1, 'through': round(hi, 3), 'counts': [], 'active': []}
        for ref in MODELS:
            records = [e for e in data['steps'] if e.get('asset') == ref and
                       e['t_end_s'] > lo and e['t_start_s'] < hi]
            frame['active'].append(bool(records))
            frame['counts'].append(sum(e['t_end_s'] <= hi and e['status'] == 'completed' for e in records))
        frames.append(frame)
    return dict(schema=1, id='foundry_optics', revision=REV, sourceSHA256=SHA,
                sourceSteps=len(data['steps']), stations=stations, frames=frames)


if __name__ == '__main__':
    result = project(Path(sys.argv[1]).read_bytes())
    (ROOT/'replay/optics.json').write_text(json.dumps(result, indent=2)+'\n')
    print('Projected', len(result['frames']), 'windows and',
          sum(sum(f['counts']) for f in result['frames']), 'completions')
