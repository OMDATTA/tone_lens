from pathlib import Path
for stage in ('train.py','domains.py'):
    path=Path(__file__).with_name(stage)
    exec(compile(path.read_text(),str(path),'exec'))
