import io
import os
import zipfile

from tests.unit import base  # noqa: F401  (installs builtins._)
from chirp.webui import library
from chirp.webui import session as sessmod
from chirp.webui import tables
from chirp.wxui import config


def rows_of(items):
    return [{'id': 't-%i' % i, 'url': None, 'props': p}
            for i, p in enumerate(items)]


def test_csv_spanish_headers_and_semicolons():
    data = ('Nombre;Frecuencia (MHz);Modo;Desplazamiento;Tono;Notas;Zona\n'
            'ED4ZAB;145,600;FM;-0,6;88.5;Repetidor;Madrid\n'
            'Torre LEMD;118.150;AM;;;Aeropuerto;Madrid\n'
            'Vacía;;;;;;\n').encode('cp1252')
    items = tables.read_table(data, 'lista.csv')
    assert len(items) == 3
    entries = library.map_rows(rows_of(items), 'table')
    rpt, twr, bad = entries
    assert rpt['freq'] == 145600000 and rpt['duplex'] == '-'
    assert rpt['offset'] == 600000 and rpt['tmode'] == 'Tone'
    assert rpt['rtone'] == 88.5 and rpt['zone'] == 'Madrid'
    assert twr['mode'] == 'AM' and twr['duplex'] == ''
    assert bad['status'] == 'not_frequency'


def test_frequency_units():
    assert tables.parse_freq('145.500') == 145500000
    assert tables.parse_freq('145,5') == 145500000
    assert tables.parse_freq('446006.25 kHz') == 446006250
    assert tables.parse_freq('145500000') == 145500000
    assert tables.parse_freq('118150') == 118150000      # kHz, no unit
    assert tables.parse_freq('n/a') is None


def test_tx_frequency_column_gives_duplex():
    items = [{'Name': 'Rpt', 'RX': '438.950', 'TX': '431.350'}]
    e = library.map_rows(rows_of(items), 'table')[0]
    assert (e['duplex'], e['offset']) == ('-', 7600000)


def test_chirp_csv_export_uses_chirp_profile():
    data = (b'Location,Name,Frequency,Duplex,Offset,Tone,rToneFreq,'
            b'cToneFreq,Mode\n1,RPT,145.600000,-,0.600000,Tone,88.5,88.5,FM\n')
    e = library.map_rows(rows_of(tables.read_table(data, 'x.csv')),
                         'table')[0]
    assert e['freq'] == 145600000 and e['duplex'] == '-'
    assert e['location'] == 1


def make_xlsx(grid):
    """A minimal .xlsx with one sheet and shared strings."""
    strings = []
    rows = []
    for r, line in enumerate(grid, 1):
        cells = []
        for c, val in enumerate(line):
            ref = '%s%i' % (chr(65 + c), r)
            if isinstance(val, (int, float)):
                cells.append('<c r="%s"><v>%r</v></c>' % (ref, val))
            else:
                strings.append(val)
                cells.append('<c r="%s" t="s"><v>%i</v></c>' % (
                    ref, len(strings) - 1))
        rows.append('<row r="%i">%s</row>' % (r, ''.join(cells)))
    ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        z.writestr('xl/workbook.xml',
                   '<workbook xmlns="%s" xmlns:r="%s"><sheets><sheet '
                   'name="Hoja1" sheetId="1" r:id="rId1"/></sheets>'
                   '</workbook>' % (ns, rel))
        z.writestr('xl/_rels/workbook.xml.rels',
                   '<Relationships xmlns="http://schemas.openxmlformats.org/'
                   'package/2006/relationships"><Relationship Id="rId1" '
                   'Target="worksheets/sheet1.xml" Type="x"/>'
                   '</Relationships>')
        z.writestr('xl/sharedStrings.xml', '<sst xmlns="%s">%s</sst>' % (
            ns, ''.join('<si><t>%s</t></si>' % s for s in strings)))
        z.writestr('xl/worksheets/sheet1.xml',
                   '<worksheet xmlns="%s"><sheetData>%s</sheetData>'
                   '</worksheet>' % (ns, ''.join(rows)))
    return buf.getvalue()


def test_xlsx_first_sheet():
    data = make_xlsx([['Name', 'Frequency', 'Mode'],
                      ['PMR1', 446.00625, 'NFM'],
                      ['Airband', 121.5, 'AM']])
    items = tables.read_table(data, 'lista.xlsx')
    assert items[0] == {'Name': 'PMR1', 'Frequency': '446.00625',
                        'Mode': 'NFM'}
    e = library.map_rows(rows_of(items), 'table')
    assert [x['freq'] for x in e] == [446006250, 121500000]


def test_local_file_source(tmp_path):
    old = config._CONFIG
    config._CONFIG = config.ChirpConfig(str(tmp_path))
    try:
        path = os.path.join(str(tmp_path), 'mis frecuencias.xlsx')
        with open(path, 'wb') as f:
            f.write(make_xlsx([['Nombre', 'Frecuencia'], ['Guardia', 121.5]]))
        s = sessmod.Session()
        lib = library.Library(s)
        lib.cache_path = os.path.join(str(tmp_path), 'lib.json')
        lib.configure(sources=[{'name': '', 'url': path}])
        src = lib.sources()[0]
        assert src['kind'] == 'file' and src['name'] == 'mis frecuencias.xlsx'
        lib.refresh()
        e = lib.entries()
        assert [x['freq'] for x in e] == [121500000]
    finally:
        config._CONFIG = old


def test_ready_made_list_is_read_only_until_saved(tmp_path):
    import pytest
    from chirp import directory
    from chirp.webui import document
    directory.import_drivers()
    src = os.path.join(str(tmp_path), 'stock.csv')
    with open(src, 'w') as f:
        f.write('Location,Name,Frequency,Duplex,Offset,Tone,Mode\n'
                '1,CALL,145.500000,,0.000000,,FM\n')
    radio = directory.get_radio('Generic_CSV')(src)
    doc = document.Document(radio, None, title='Stock.csv')
    doc.stock = 'Stock'
    assert doc.readonly and doc.summary()['stock'] == 'Stock'
    with pytest.raises(document.Busy):
        doc.put(doc.get(1))
    doc.stock = None            # what file.save does with a new path
    assert not doc.readonly
