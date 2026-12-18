"""FashionCLIP for public listing covers. The query image stays in the browser."""
from base64 import b64encode, b64decode
from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import sys
from time import monotonic
from urllib.request import Request, urlopen

MODEL = 'https://huggingface.co/ff13/fashion-clip/resolve/0f99955d944c39bfd9d035a02ac273c7a44a406b/onnx/vision_model_quantized.onnx'
SHA = 'c6d61df38ae56329347400dc42a285a4233d0c681744fb37f52129b5fe248952'
SEED = Path(__file__).with_name('initial') / 'vision.json'
COVER = re.compile(r'https://media-assets\.grailed\.com/prd/listing/[a-zA-Z0-9_./-]+')
DIM = 512


def key(url):
    return sha256(url.encode()).hexdigest()[:24]


def valid(code):
    if not isinstance(code, str) or len(code) != 684:
        return False
    try:
        raw = b64decode(code, validate=True)
        return len(raw) == DIM and any(raw)
    except ValueError:
        return False


def indexed(cards, previous):
    """Match by exact cover, never use a vector from an earlier listing photo."""
    if not isinstance(previous, dict) or previous.get('sha') != SHA:
        return {}
    entries = previous.get('entries', {})
    if not isinstance(entries, dict):
        return {}
    ids = {key(c['image']) for c in cards if COVER.fullmatch(c['image'])}
    return {k: entries[k] for k in sorted(ids) if valid(entries.get(k))}


def seed():
    return json.loads(SEED.read_text()) if SEED.exists() else {}


def session(folder):
    import onnxruntime as ort
    path = folder / 'vision_model_quantized.onnx'
    if not path.is_file() or sha256(path.read_bytes()).hexdigest() != SHA:
        with urlopen(MODEL, timeout=80) as r:
            data = r.read(90_000_000)
        if sha256(data).hexdigest() != SHA:
            raise ValueError('Unexpected FashionCLIP model digest')
        folder.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(path), options, providers=['CPUExecutionProvider'])


def pixels(data):
    from PIL import Image, ImageOps
    import numpy as np
    with Image.open(BytesIO(data), formats=['JPEG', 'PNG', 'WEBP']) as im:
        if im.width * im.height > 16_000_000:
            raise ValueError('Oversized cover')
        rgb = ImageOps.exif_transpose(im).convert('RGB')
        arr = np.asarray(ImageOps.fit(rgb, (224, 224), method=Image.Resampling.BICUBIC), dtype='float32')
    mean = np.array([0.48145466, 0.4578275, 0.40821073], dtype='float32')
    std = np.array([0.26862954, 0.26130258, 0.27577711], dtype='float32')
    return ((arr / 255 - mean) / std).transpose(2, 0, 1)[None]


def cover(url):
    if not COVER.fullmatch(url) or '..' in url:
        raise ValueError('Not a public listing cover')
    req = Request(url+'?w=320&fit=clip&auto=format', headers={'User-Agent':'ArchiveSelection/1.0'})
    with urlopen(req, timeout=10) as r:
        if not r.geturl().startswith('https://media-assets.grailed.com/'):
            raise ValueError('Unexpected image host')
        return pixels(r.read(3_000_000))


def encode(engine, tensor):
    import numpy as np
    vec = engine.run(['image_embeds'], {'pixel_values':tensor})[0][0]
    peak = np.max(np.abs(vec))
    if vec.shape != (DIM,) or not np.isfinite(peak) or peak <= 0:
        raise ValueError('Invalid FashionCLIP output')
    return b64encode(np.rint(vec * (127 / peak)).astype('int8').tobytes()).decode()


def build(cards, previous, folder, seconds=140):
    entries = indexed(cards, previous)
    todo = {key(c['image']):c['image'] for c in cards if COVER.fullmatch(c['image']) and key(c['image']) not in entries}
    print('Covers retained',len(entries),'pending',len(todo),flush=True)
    if todo:
        engine = session(folder)
        deadline = monotonic() + seconds
        with ThreadPoolExecutor(max_workers=5) as pool:
            # Bound decoded images in memory and let market refreshes finish on time.
            jobs = iter(todo.items())
            for start in range(0, len(todo), 25):
                if monotonic() > deadline:
                    break
                batch = [next(jobs) for _ in range(min(25,len(todo)-start))]
                futures = {pool.submit(cover,url):k for k,url in batch}
                for job in as_completed(futures):
                    try:
                        entries[futures[job]] = encode(engine, job.result())
                    except (OSError, ValueError, RuntimeError) as exc:
                        if start == 0:
                            print('Skipped cover',type(exc).__name__,flush=True)
                if start % 100 == 0:
                    print('Indexed',len(entries),flush=True)
    print('FashionCLIP coverage',len(entries),'of',len(cards),flush=True)
    return dict(sha=SHA, entries=dict(sorted(entries.items())))


if __name__ == '__main__':
    from studio import public_feed
    board_file, cache = map(Path,sys.argv[1:3])
    snapshot = public_feed.decode(board_file.read_text())
    cards = public_feed.board(snapshot)['cards']
    result = build(cards, snapshot.get('vision') or seed(), cache, int(sys.argv[3]) if len(sys.argv)>3 else 140)
    if not result['entries']:
        raise RuntimeError('No usable image features')
    snapshot['vision'] = result
    temp = board_file.with_suffix('.next')
    temp.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(',',':')).replace('},{','},\n{')+'\n')
    temp.replace(board_file)
