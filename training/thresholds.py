"""Replay the original English sarcasm splits and publish only aggregate counts."""
import ast
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

import pandas as pd
from sklearn.model_selection import train_test_split

SEED = 42
root = Path(__file__).resolve().parents[1]
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "cache"
report = json.loads((root / "public/report.json").read_text())

# Share the training definitions without executing downloads or model fitting.
source = Path(__file__).with_name("train.py")
tree = ast.parse(source.read_text(encoding="utf-8"))
tree.body = [f for f in tree.body if isinstance(f, ast.FunctionDef)
             and f.name in ("normalize", "prepare")]
exec(compile(tree, str(source), "exec"))


def read(name):
    path = cache / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != report["sources"][name]["sha256"]:
        raise ValueError(f"Unexpected dataset version for {name}")
    df = pd.read_csv(path).rename(columns={"tweet": "text", "sarcastic": "y"})
    return df[["text", "y"]].dropna()


_, validation, test = prepare([read("train.En.csv"), read("task_A_En_test.csv")])
parts = {name: df[["text", "y"]].values.tolist()
         for name, df in (("validation", validation), ("test", test))}
subprocess.run(["node", "training/thresholds.mjs"], cwd=root,
               input=json.dumps(parts), text=True, check=True)
