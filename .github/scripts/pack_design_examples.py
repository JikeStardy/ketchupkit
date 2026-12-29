"""Rebuild the reviewed MIT snapshot from a local GitHub source ZIP. No network."""
import argparse
import csv
import hashlib
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ASSETS = Path(__file__).resolve().parents[2] / "skills/design/assets"
# Public VoltAgent commit recorded in the ZIP comment.
REVISION = "2f5d1079d7401716c2fc6f49a7fa4e0974c28e61"  # pragma: allowlist secret
# Pin the paths and uncompressed bytes so changes in ZIP metadata don't matter.
DIGEST = "db1fd8cbc6bd17e6a38e9ad0b214358bef59932093c1872766237e2a6654a6bf"  # pragma: allowlist secret


def build(source):
    with (ASSETS / "examples.tsv").open(encoding="utf-8", newline="") as stream:
        names = {f"design-md/{row['slug']}/DESIGN.md" for row in csv.DictReader(stream, delimiter="\t")
                 if row["offline"] == "original"}
    names.add("LICENSE")
    result = BytesIO()
    digest = hashlib.sha256()
    with ZipFile(source) as upstream, ZipFile(result, "w") as bundle:
        if upstream.comment != REVISION.encode():
            raise ValueError("Expected the reviewed GitHub snapshot " + REVISION)
        bundle.comment = upstream.comment
        for name in sorted(names):
            data = upstream.read(f"awesome-design-md-{REVISION}/{name}")
            if name == "LICENSE" and data != (ASSETS / "VoltAgent-LICENSE.txt").read_bytes():
                raise ValueError("License mismatch")
            if b"getdesign.md/license" in data:
                raise ValueError(f"Separate distribution terms in {name}")
            digest.update(name.encode() + b"\0" + data + b"\0")
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            bundle.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    if digest.hexdigest() != DIGEST:
        raise ValueError("Unexpected snapshot content. Review the files and licensing before updating.")
    (ASSETS / "awesome-design-md.zip").write_bytes(result.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    build(parser.parse_args().source)
