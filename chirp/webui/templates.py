# Copyright 2026 CHIRP contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <http://www.gnu.org/licenses/>.

"""The frequency list template people can fill in, as CSV or Excel.

Its column names are ones tables.map_table recognises, so a filled-in
copy can be added to the library as it is. The example rows are generic
(licence-free channels, calling frequencies, a made-up repeater).
"""

import csv
import io
import zipfile
from xml.sax.saxutils import escape

COLUMNS = {
    'es': ['Frecuencia', 'Nombre', 'Modo', 'Duplex', 'Desplazamiento',
           'Tono', 'Comentario', 'Categoría', 'Zona', 'Latitud', 'Longitud',
           'Enlace'],
    'en': ['Frequency', 'Name', 'Mode', 'Duplex', 'Offset', 'Tone',
           'Comment', 'Category', 'Zone', 'Latitude', 'Longitude', 'Link'],
}
EXAMPLES = {
    'es': [
        ['446.00625', 'PMR 1', 'NFM', '', '', '', 'PMR446 canal 1, uso libre',
         'PMR446', '', '', '', ''],
        ['145.500', 'LLAMADA 2M', 'FM', '', '', '',
         'Frecuencia de llamada en FM', 'Radioaficionados', '', '', '', ''],
        ['145.600', 'REPETIDOR R0', 'FM', '-', '0.6', '88.5',
         'Ejemplo: cámbialo por un repetidor de tu zona', 'Radioaficionados',
         'Madrid', '40.4168', '-3.7038', ''],
        ['121.500', 'EMERG AIRE', 'AM', '', '', '',
         'Emergencia aeronáutica, solo escucha', 'Aeronáutica', '', '', '',
         ''],
        ['156.800', 'MARINA 16', 'FM', '', '', '',
         'Canal 16 marítimo, solo escucha', 'Marítima', '', '', '', ''],
    ],
    'en': [
        ['446.00625', 'PMR 1', 'NFM', '', '', '',
         'PMR446 channel 1, licence-free', 'PMR446', '', '', '', ''],
        ['145.500', 'CALL 2M', 'FM', '', '', '', 'FM calling frequency',
         'Amateur', '', '', '', ''],
        ['145.600', 'REPEATER R0', 'FM', '-', '0.6', '88.5',
         'Example: replace it with a repeater near you', 'Amateur', 'Madrid',
         '40.4168', '-3.7038', ''],
        ['121.500', 'AIR GUARD', 'AM', '', '', '',
         'Aviation emergency, listen only', 'Aviation', '', '', '', ''],
        ['156.800', 'MARINE 16', 'FM', '', '', '',
         'Marine channel 16, listen only', 'Marine', '', '', '', ''],
    ],
}


def rows(lang):
    lang = 'es' if lang == 'es' else 'en'
    return [COLUMNS[lang]] + EXAMPLES[lang]


def as_csv(lang):
    """Comma separated, dot decimals, UTF-8 with BOM so Excel shows accents."""
    out = io.StringIO()
    csv.writer(out, lineterminator='\r\n').writerows(rows(lang))
    return out.getvalue().encode('utf-8-sig')


def _col(i):
    s = ''
    i += 1
    while i:
        i, r = divmod(i - 1, 26)
        s = chr(65 + r) + s
    return s


def as_xlsx(lang):
    """A one-sheet workbook. Every cell is text, so a spreadsheet set to
    Spanish does not read 145.500 as one hundred and forty-five thousand."""
    sheet = []
    for r, row in enumerate(rows(lang), 1):
        cells = ''.join(
            '<c r="%s%i" t="inlineStr"%s><is><t>%s</t></is></c>' % (
                _col(c), r, ' s="1"' if r == 1 else '', escape(v))
            for c, v in enumerate(row) if v != '')
        sheet.append('<row r="%i">%s</row>' % (r, cells))
    widths = ''.join('<col min="%i" max="%i" width="%i" customWidth="1"/>' % (
        i, i, w) for i, w in enumerate(
            (12, 16, 8, 8, 14, 8, 44, 18, 14, 10, 10, 24), 1))
    parts = {
        '[Content_Types].xml':
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/'
            'content-types"><Default Extension="rels" ContentType="'
            'application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/'
            'vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="'
            'application/vnd.openxmlformats-officedocument.spreadsheetml.'
            'worksheet+xml"/><Override PartName="/xl/styles.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.'
            'spreadsheetml.styles+xml"/></Types>',
        '_rels/.rels':
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/'
            '2006/relationships"><Relationship Id="rId1" Type="http://'
            'schemas.openxmlformats.org/officeDocument/2006/relationships/'
            'officeDocument" Target="xl/workbook.xml"/></Relationships>',
        'xl/workbook.xml':
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/'
            'spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats'
            '.org/officeDocument/2006/relationships"><sheets><sheet name="'
            '%s" sheetId="1" r:id="rId1"/></sheets></workbook>' % (
                'Frecuencias' if lang == 'es' else 'Frequencies'),
        'xl/_rels/workbook.xml.rels':
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/'
            '2006/relationships"><Relationship Id="rId1" Type="http://schemas'
            '.openxmlformats.org/officeDocument/2006/relationships/worksheet"'
            ' Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'
            'http://schemas.openxmlformats.org/officeDocument/2006/'
            'relationships/styles" Target="styles.xml"/></Relationships>',
        'xl/styles.xml':
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<styleSheet xmlns="http://schemas.openxmlformats.org/'
            'spreadsheetml/2006/main"><numFmts count="0"/><fonts count="2">'
            '<font><sz val="11"/><name val="Calibri"/></font><font><b/>'
            '<sz val="11"/><name val="Calibri"/></font></fonts><fills '
            'count="1"><fill><patternFill patternType="none"/></fill></fills>'
            '<borders count="1"><border/></borders><cellStyleXfs count="1">'
            '<xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49"/>'
            '<xf numFmtId="49" fontId="1" applyFont="1"/></cellXfs>'
            '</styleSheet>',
        'xl/worksheets/sheet1.xml':
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/'
            'spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId='
            '"0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" '
            'state="frozen"/></sheetView></sheetViews><cols>%s</cols>'
            '<sheetData>%s</sheetData></worksheet>' % (widths,
                                                         ''.join(sheet)),
    }
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, text in parts.items():
            z.writestr(name, text)
    return out.getvalue()
