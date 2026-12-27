"""Extracts English station names in Japan from Overture Maps (OpenStreetMap-derived, ODbL).

Usage: python scripts/extract-station-names.py .cache/overture.json   (needs pyarrow)
"""
import collections, json, sys
from concurrent.futures import ThreadPoolExecutor
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq

RELEASE = "2026-12-16.0"
KEEP = pa.array(["railway_station", "railway_halt", "subway_station", "tram_stop", "stop_position", "platform"])
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": __import__("os").environ["HTTPS_PROXY"]} if "HTTPS_PROXY" in __import__("os").environ else {}))
root = f"overturemaps-us-west-2/release/{RELEASE}/theme=base/type=infrastructure"

def groups(path):
    m = pq.ParquetFile(s3.open_input_file(path)).metadata
    ix = {m.schema.column(i).path: i for i in range(m.num_columns)}
    for g in range(m.num_row_groups):
        st = lambda c: m.row_group(g).column(ix["bbox." + c]).statistics
        if st("xmin").min < 146.5 and st("xmax").max > 122.5 and st("ymin").min < 46 and st("ymax").max > 24:
            yield path, g

def read(job):
    t = pq.ParquetFile(s3.open_input_file(job[0])).read_row_group(job[1], columns=["subtype", "class", "names", "bbox"])
    t = t.filter(pc.and_(pc.equal(t["subtype"], "transit"), pc.is_in(t["class"], KEEP)))
    for r in t.to_pylist():
        b, n = r["bbox"], r["names"]
        x, y = (b["xmin"] + b["xmax"]) / 2, (b["ymin"] + b["ymax"]) / 2
        if n and 122 < x < 147 and 23 < y < 46.5:
            yield [r["class"], n["primary"], dict(n["common"] or []), round(x, 5), round(y, 5)]

with ThreadPoolExecutor(8) as ex:
    jobs = [j for l in ex.map(lambda f: list(groups(f.path)), s3.get_file_info(fs.FileSelector(root))) for j in l]
    rows = [r for l in ex.map(lambda j: list(read(j)), jobs) for r in l]
json.dump(rows, open(sys.argv[1], "w"), ensure_ascii=False)
print(len(rows), collections.Counter(r[0] for r in rows))
