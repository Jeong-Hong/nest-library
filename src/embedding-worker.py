"""Nest-only offline JSON-lines worker; uses the user's existing Python/model."""
import argparse
import contextlib
import json
import os
from pathlib import Path
import sys

# The Node pipe is UTF-8 even when Windows' active code page is CP949.
sys.stdin.reconfigure(encoding='utf-8', errors='strict')
sys.stdout.reconfigure(encoding='utf-8', errors='strict')
sys.stderr.reconfigure(encoding='utf-8', errors='backslashreplace')

parser = argparse.ArgumentParser()
parser.add_argument('--model-dir', required=True)
parser.add_argument('--input-dir', required=True)
args = parser.parse_args()
model_dir = Path(args.model_dir).resolve(strict=True)
input_dir = Path(args.input_dir).resolve(strict=True)
os.environ.update(HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1',
                  HF_HUB_DISABLE_TELEMETRY='1', DO_NOT_TRACK='1',
                  TOKENIZERS_PARALLELISM='false')

def emit(value):
    print(json.dumps(value, ensure_ascii=False, allow_nan=False), flush=True)

try:
    with contextlib.redirect_stdout(sys.stderr):
        import torch
        from sentence_transformers import SentenceTransformer
        if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported(including_emulation=False):
            raise RuntimeError('EmbeddingGemma 2 requires CUDA with native BF16 in this configuration.')
        model = SentenceTransformer(str(model_dir), device='cuda', local_files_only=True,
                                    trust_remote_code=False,
                                    model_kwargs={'dtype': torch.bfloat16},
                                    config_kwargs={'audio_config': None})
    emit({'type': 'ready', 'model': 'google/embeddinggemma-2', 'dimension': 768,
          'device': str(model.device), 'dtype': str(model.dtype)})
except Exception as error:
    emit({'type': 'fatal', 'error': str(error)[:1000]})
    sys.exit(1)

for line in sys.stdin:
    request = None
    try:
        if len(line) > 200000:
            raise ValueError('Embedding request too large.')
        request = json.loads(line)
        kind, value = request['kind'], request['value']
        if kind not in ('query', 'document', 'image') or not isinstance(value, str):
            raise ValueError('Invalid embedding request.')
        if kind == 'image':
            image = Path(value).resolve(strict=True)
            if not image.is_relative_to(input_dir) or image.suffix.lower() != '.png':
                raise ValueError('Only Nest-owned prepared PNG inputs are accepted.')
            if image.stat().st_size > 8 * 1024 * 1024:
                raise ValueError('Prepared image is too large.')
            source, options = {'image': str(image)}, {}
        else:
            if not value.strip() or len(value) > 12000:
                raise ValueError('Text length must be 1 to 12000 characters.')
            source = value
            options = {'prompt_name': 'SearchQuery'} if kind == 'query' else {}
        with contextlib.redirect_stdout(sys.stderr), torch.inference_mode():
            embedding = model.encode(source, convert_to_tensor=True,
                                     show_progress_bar=False, **options)
            vector = embedding.detach().float().reshape(-1)
            if vector.numel() != 768 or not torch.isfinite(vector).all().item():
                raise RuntimeError('Invalid embedding output.')
            norm = torch.linalg.vector_norm(vector)
            if norm.item() <= 0:
                raise RuntimeError('Zero embedding output.')
            vector = (vector / norm).cpu().tolist()
        emit({'id': request['id'], 'vector': vector})
    except Exception as error:
        emit({'id': request.get('id') if isinstance(request, dict) else None,
              'error': str(error)[:1000]})
