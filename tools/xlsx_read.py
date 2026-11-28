"""Minimal stdlib .xlsx reader."""
import zipfile, re
import xml.etree.ElementTree as ET
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
RNS = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'

def col_idx(ref):
    letters = re.match(r'[A-Z]+', ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1

def read_sheet(path, sheet_name):
    z = zipfile.ZipFile(path)
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    target = None
    for s in wb.find(NS + 'sheets'):
        if s.get('name') == sheet_name:
            target = rels[s.get(RNS)]
    target = target.lstrip('/')
    if not target.startswith('xl/'):
        target = 'xl/' + target
    sst = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')):
            sst.append(''.join(t.text or '' for t in si.iter(NS + 't')))
    rows = []
    for _, el in ET.iterparse(z.open(target)):
        if el.tag == NS + 'row':
            row = {}
            for c in el.findall(NS + 'c'):
                v = c.find(NS + 'v')
                t = c.get('t')
                if t == 'inlineStr':
                    val = ''.join(x.text or '' for x in c.iter(NS + 't'))
                elif v is None:
                    continue
                elif t == 's':
                    val = sst[int(v.text)]
                else:
                    val = v.text
                row[col_idx(c.get('r'))] = val
            if row:
                rows.append([row.get(i) for i in range(max(row) + 1)])
            el.clear()
    return rows
