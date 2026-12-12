from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import urllib.request, zipfile, tarfile, io, gzip, hashlib, json

root=Path(__file__).resolve().parents[1]
cache=root/'backups/model-sources';cache.mkdir(parents=True,exist_ok=True)
for old in [root/'public/models/vosk-tr.zip',root/'public/ocr/tur.traineddata',root/'public/ocr/eng.traineddata']:
    if old.exists():old.replace(cache/old.name)
def download(url, target):
    target=root/target;target.parent.mkdir(parents=True,exist_ok=True)
    if not target.exists():
        with urllib.request.urlopen(url,timeout=180) as response, target.open('wb') as output:
            while chunk:=response.read(1024*1024): output.write(chunk)
    print(target.name,target.stat().st_size,flush=True)
    return target
jobs=[
 ('https://alphacephei.com/vosk/models/vosk-model-small-tr-0.3.zip','backups/model-sources/vosk-tr.zip'),
 ('https://huggingface.co/onnxmodelzoo/mnist-12/resolve/main/mnist-12.onnx','public/models/mnist.onnx'),
 ('https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/tur.traineddata','backups/model-sources/tur.traineddata'),
 ('https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata','backups/model-sources/eng.traineddata'),
]
jobs.extend((f'https://raw.githubusercontent.com/kimseungdae/ink-on/2585994ee11fe2ed98065c555c4aae8ee9096209/public/models/comer/{name}',f'public/models/comer/{name}') for name in ['encoder_int8.onnx','decoder_int8.onnx','vocab.json'])
with ThreadPoolExecutor(max_workers=4) as pool: list(pool.map(lambda j: download(*j),jobs))
archive=root/'public/models/vosk-tr.tar.gz'
if True:
    with zipfile.ZipFile(cache/'vosk-tr.zip') as z, tarfile.open(archive,'w:gz',compresslevel=5) as t:
        for name in z.namelist():
            relative='/'.join(name.split('/')[1:])
            if name.endswith('/'):
                item=tarfile.TarInfo('model/'+relative);item.type=tarfile.DIRTYPE;item.mode=0o755;t.addfile(item);continue
            item=tarfile.TarInfo('model/'+relative);data=z.read(name);item.size=len(data);t.addfile(item,io.BytesIO(data))
for lang in ['tur','eng']:
    source=cache/f'{lang}.traineddata';target=root/f'public/ocr/{lang}.traineddata.gz'
    if not target.exists():
        with gzip.open(target,'wb',compresslevel=6) as f:f.write(source.read_bytes())
manifest=[{'url':url,'file':file,'sha256':hashlib.sha256((root/file).read_bytes()).hexdigest()} for url,file in jobs]
(root/'resources/MODELS.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
print('Offline models ready',flush=True)
