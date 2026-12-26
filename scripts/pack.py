"""python3 scripts/pack.py DIST ZIP [WORDS]: zips the contents of DIST (not the folder) and stops if anything private is inside.

WORDS is an optional file outside this repository with one private word a line. The same input always gives the same zip."""
import hashlib, pathlib, re, sys, zipfile

dist, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
words = [w.strip() for w in open(sys.argv[3]) if w.strip()] if len(sys.argv) > 3 else []
files = sorted(p for p in dist.rglob("*") if p.is_file())
names = [p.relative_to(dist).as_posix() for p in files]
RULES = {
    "source map": r"sourceMappingURL|\"sourcesContent\"",
    "private path": r"/(?:home|Users|root|srv|tmp|mnt)/|/data/(?:ttl|workstreams|[a-z]+/)|[A-Z]:\\\\|file://",
    "key or token": r"A(?:KIA|SIA)[0-9A-Z]{16}|gh[pousr]_\w{20,}|github_pat_|sk-[\w-]{20,}|xox[abp]-|-----BEGIN|aws_(?:secret|access|session)|eyJ[\w-]{15,}\.",
    "e-mail address": r"[\w.+-]+@[\w-]+\.[a-z]{2,}",
    "address on this network": r"localhost|127\.0\.0\.1|\b(?:10|192\.168)\.\d+\.\d+\.\d+\b",
}
if words:
    RULES["private word"] = r"(?i)\b(?:" + "|".join(map(re.escape, words)) + r")\b"
bad = [n for n in names if n.endswith(".map") or any(part.startswith(".") for part in n.split("/"))]
if bad: sys.exit(f"should not be there: {bad}")
if any(p.is_symlink() for p in dist.rglob("*")): sys.exit("a link is in the folder")
found = [(n, rule, m.group()[:60]) for n, p in zip(names, files) for rule, r in RULES.items() for m in re.finditer(r, n + "\n" + p.read_bytes().decode("latin-1"))]
if found: sys.exit("\n".join(map(str, found)))
for need in ("index.html", "404.html", "customHttp.yml"):
    if need not in names: sys.exit(f"missing at the top level: {need}")
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n, p in zip(names, files):
        i = zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = 0o644 << 16
        z.writestr(i, p.read_bytes())
print(f"{len(files)} files searched for: {', '.join(RULES)}. Nothing found.")
for n, p in zip(names, files): print(hashlib.sha256(p.read_bytes()).hexdigest(), p.stat().st_size, n)
print("zip", hashlib.sha256(out.read_bytes()).hexdigest(), out.stat().st_size, "bytes")
