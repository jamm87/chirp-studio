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

"""Memory filter query language, ported from chirp/wxui/memquery.py.

The wx module builds its parser inside a wx.TextCtrl subclass, so the grammar
(memquery.py LANG, lines 29-46) and Interpreter (lines 64-131) are copied here
without the widget. Syntax examples:

    name="CALL"   name~"rpt"   freq<144,148>   mode IN ["FM","NFM"]
    freq<430,440> AND tmode="Tone"     ( ... ) OR ( ... )
"""

import inspect
import logging
import re

import lark

from chirp import chirp_common

LANG = """
start: qexpr
qexpr: qexpr (OPERATOR qexpr)* | "(" qexpr ")" | _expr
QUOTE: /"/
PROPERTY: /[a-z0-9_]+/
TEXT: /[^"]+/
INT: /[0-9]+/
FLOAT: /[0-9]+\\.[0-9]+/
OPERATOR: "AND"i | "OR"i
value: QUOTE TEXT QUOTE | INT | FLOAT
_list: "[" value ("," value)* "]"
_expr: equal | match | contains | range
equal: PROPERTY "=" value
contains: PROPERTY "IN"i _list
match: PROPERTY "~" value
range: PROPERTY "<" value "," value ">"
%ignore " "
"""

MEM_FIELDS_SKIP = ['CSV_FORMAT', 'empty', 'extd_number', 'immutable', 'vfo',
                   'extra']
MEM_FIELDS = [x for x in dir(chirp_common.Memory)
              if not x.startswith('_') and x not in MEM_FIELDS_SKIP and
              not inspect.isfunction(getattr(chirp_common.Memory, x))]

_PARSER = None
LOG = logging.getLogger(__name__)


class QueryError(ValueError):
    pass


def union(a, b):
    return list({x.number: x for x in a + b}.values())


def intersection(a, b):
    only = {x.number for x in a} & {x.number for x in b}
    return list({x.number: x for x in a + b if x.number in only}.values())


class Interpreter(lark.Transformer):
    def __init__(self, memories, visit_tokens=True):
        self._memories = memories
        super().__init__(visit_tokens)

    def _val(self, tree):
        value = tree if isinstance(tree, lark.Token) else tree.children[0]
        if value.type == 'TEXT':
            return value.value
        elif value.type == 'INT':
            return int(value.value)
        elif value.type == 'FLOAT':
            return float(value.value)
        raise QueryError('Unsupported value type %r' % value.type)

    def _get(self, mem, key):
        if key not in MEM_FIELDS:
            raise QueryError(_('Unknown field %s') % key)
        if key == 'freq':
            return mem.freq / 1000000
        if key == 'offset':
            return mem.offset / 1000000
        if key == 'power':
            return str(mem.power) if mem.power is not None else ''
        return getattr(mem, key)

    def equal(self, items):
        prop = items[0].value
        value = self._val(items[1])
        return [x for x in self._memories
                if _eq(self._get(x, prop), value)]

    def contains(self, items):
        prop = items[0].value
        opts = [self._val(x) for x in items[1:]]
        return [x for x in self._memories
                if any(_eq(self._get(x, prop), o) for o in opts)]

    def match(self, items):
        prop = items[0].value
        value = str(self._val(items[1]))
        return [x for x in self._memories
                if re.search(value, str(self._get(x, prop)), re.IGNORECASE)]

    def range(self, items):
        prop = items[0].value
        lo = self._val(items[1])
        hi = self._val(items[2])
        return [x for x in self._memories if lo <= self._get(x, prop) <= hi]

    def value(self, items):
        return items[0] if len(items) == 1 else items[1]

    def OPERATOR(self, item):
        return union if item.upper() == 'OR' else intersection

    def qexpr(self, items):
        while len(items) > 2:
            left = items.pop(0)
            op = items.pop(0)
            right = items.pop(0)
            items.insert(0, op(left, right))
        return items[0]


def _eq(a, b):
    if isinstance(a, str) and isinstance(b, str):
        return a.lower() == b.lower()
    try:
        return float(a) == float(b)
    except (TypeError, ValueError):
        return str(a) == str(b)


def _parser():
    global _PARSER
    if _PARSER is None:
        _PARSER = lark.Lark(LANG)
    return _PARSER


def _simple_search(memories, text):
    """Fallback used by memedit._do_filter_query for plain words."""
    text = text.lower()
    out = []
    for m in memories:
        buf = ' '.join(str(x) for x in (
            m.name, chirp_common.format_freq(m.freq), m.comment, m.mode,
            m.tmode, m.extd_number)).lower()
        if text in buf:
            out.append(m)
    return out


def _explain(query):
    """Say what an unfinished or wrong query is missing."""
    m = re.search(r'(\w+)\s*[<>][^,>]*$', query)
    if m:
        return 'A range needs two values, like %s<144,148>' % m.group(1)
    m = re.search(r'(\w+)\s*([=~])\s*(?:[^"\d\s]\S*)?$', query)
    if m:
        return 'Put the value in quotes, like %s%s"CALL"' % m.groups()
    if query.count('"') % 2:
        return 'A closing quote is missing'
    return 'This filter is not complete or not valid'


def filter_memories(memories, query):
    """Return the memories matching @query (non-empty memories only).

    Plain alphanumeric text does a substring search like the wx editor;
    anything else must parse as a query or QueryError is raised.
    """
    memories = [m for m in memories if not m.empty]
    query = (query or '').strip()
    if not query:
        return memories
    try:
        tree = _parser().parse(query)
        result = Interpreter(memories).transform(tree)
        return result.children[0]
    except lark.exceptions.VisitError as e:
        raise QueryError(str(e.orig_exc))
    except lark.exceptions.LarkError as e:
        if re.match(r'^[\w .\-/]+$', query):
            return _simple_search(memories, query)
        LOG.debug('Invalid query %r: %s', query, e)
        raise QueryError(_explain(query))
