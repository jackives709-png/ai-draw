"""Create a new, private, consistent copy of a legacy classroom data folder.

Usage: python tools/copy-legacy-data.py PATH_TO_OLD_DATA NEW_EMPTY_DESTINATION
Never run on top of an existing data directory. The source is opened read-only.
"""
import argparse
import hashlib
import json
import re
import shutil
import sqlite3
from pathlib import Path

def copy_data(source, destination):
    source, destination = Path(source).resolve(), Path(destination).resolve()
    if not source.is_dir() or not (source / "accounts.db").is_file():
        raise ValueError("Source must contain accounts.db")
    if destination.exists() or destination == source or source in destination.parents or destination in source.parents:
        raise ValueError("Destination must be a new independent directory")
    files = [p for p in source.iterdir() if p.is_file() and re.fullmatch(r"\d+-[0-9a-f]{40}", p.name)]
    destination.mkdir(parents=True)
    with sqlite3.connect((source/"accounts.db").as_uri()+"?mode=ro",uri=True) as src:
        with sqlite3.connect(destination/"accounts.db") as dst:
            src.backup(dst)
            if dst.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise RuntimeError("Database verification failed; retain source and investigate")
    for p in files:
        if p.is_symlink():
            raise ValueError("Unexpected symbolic link")
        shutil.copy2(p, destination/p.name)
        with p.open("rb") as original, (destination/p.name).open("rb") as copied:
            if hashlib.file_digest(original,"sha256").digest() != hashlib.file_digest(copied,"sha256").digest():
                raise RuntimeError("Asset verification failed")
    print(json.dumps({"database": "verified", "image_files":len(files), "bytes":sum(p.stat().st_size for p in files)},ensure_ascii=False))

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("source");parser.add_argument("destination")
    args=parser.parse_args()
    copy_data(args.source,args.destination)
