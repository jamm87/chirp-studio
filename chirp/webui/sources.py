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

"""Online repeater/frequency sources, described as forms for the web UI.

Each source declares its fields (a small schema the frontend renders) and
turns the submitted values into the params dict that the backend source
class in chirp/sources expects - the same params the wx dialogs in
chirp/wxui/query_sources.py build. Queries run as jobs; the result radio
opens as a read-only document.
"""

import logging

from chirp import bandplan
from chirp.sources import amsats
from chirp.sources import base
from chirp.sources import dmrmarc
from chirp.sources import mapy73pl
from chirp.sources import przemienniki_eu
from chirp.sources import przemienniki_net
from chirp.sources import repeaterbook

LOG = logging.getLogger(__name__)

PRZ_NET_COUNTRIES = sorted(['at', 'bg', 'by', 'ch', 'cz', 'de', 'dk', 'es',
                            'fi', 'fr', 'hu', 'is', 'it', 'lt', 'lv', 'no',
                            'nl', 'pl', 'ro', 'ru', 'se', 'si', 'sk', 'ua',
                            'uk'])
MAPY73 = [('pl-fmpoland', 'FM-Poland network'), ('pl-fmlink', 'Poland FM-LINK'),
          ('pl-dmr', 'Poland DMR'), ('pl-c4fm', 'Poland C4FM'),
          ('pl-dstar', 'Poland DSTAR'), ('pl-fm', 'Poland FM'),
          ('cz-fm', 'Czechia FM'), ('sk-fm', 'Slovakia FM'),
          ('fi-fm', 'Finland FM'), ('se-fm', 'Sweden FM'),
          ('no-fm', 'Norway FM'), ('bg-fm', 'Bulgaria FM'),
          ('dk-fm', 'Denmark FM'), ('de-fm', 'Germany FM'),
          ('si-fm', 'Slovenia FM'), ('is-fm', 'Iceland FM')]
SATNOGS_MODES = ['FM', 'FMN', 'USB', 'LSB', 'CW', 'AM', 'DSB', 'BPSK',
                 'QPSK', 'GMSK', 'GFSK', 'FSK', 'AFSK', 'MSK', 'LoRa', 'APT',
                 'SSTV', 'DVB', 'AHRPT']


def _f(name, label, type='text', **kw):
    d = {'name': name, 'label': label, 'type': type}
    d.update(kw)
    return d


def _location_fields():
    return [
        _f('lat', _('Latitude'), placeholder='40.4168',
           hint=_('Optional. Sorts and limits results by distance')),
        _f('lon', _('Longitude'), placeholder='-3.7038'),
        _f('dist', _('Distance (km)'), 'number', placeholder='100'),
    ]


class Source:
    id = ''
    name = ''
    info = ''
    link = ''
    # English country names the source covers; None means worldwide
    countries = None

    def fields(self, session):
        return []

    def radio(self):
        raise NotImplementedError()

    def params(self, values, session):
        return dict(values)


class RepeaterBookSource(Source):
    id = 'repeaterbook'
    name = 'RepeaterBook'
    link = 'https://repeaterbook.com'

    @property
    def info(self):
        return _("Amateur Radio's most comprehensive, worldwide, free "
                 "repeater directory.")

    def fields(self, session):
        bands = bandplan.BandPlans(session.conf).get_repeater_bands()
        return [
            _f('country', _('Country'), 'select',
               options=repeaterbook.COUNTRIES,
               default='Spain' if 'Spain' in repeaterbook.COUNTRIES else
               repeaterbook.NA_COUNTRIES[0]),
            _f('state', _('State / province'), 'select',
               options_by={'country': repeaterbook.STATES},
               fallback=[_('All')]),
            _f('service', _('Service'), 'select',
               options=[_('Amateur'), _('GMRS')],
               show_if={'country': 'United States'}),
            *_location_fields(),
            _f('filter', _('Filter'), placeholder=_('County, landmark…')),
            _f('bands', _('Only these bands'), 'multi',
               options=[b.name for b in bands]),
            _f('modes', _('Only these modes'), 'multi',
               options=list(repeaterbook.MODES)),
            _f('openonly', _('Open repeaters only'), 'bool'),
            _f('fmconv', _('Show dual-mode digital repeaters as FM'), 'bool'),
            _f('cached', _('Include results from other areas already '
                           'downloaded'), 'bool'),
        ]

    def radio(self):
        return repeaterbook.RepeaterBook()

    def params(self, values, session):
        bands = {b.name: b.limits for b in
                 bandplan.BandPlans(session.conf).get_repeater_bands()}
        service = values.get('service') or ''
        return {
            'country': values.get('country'),
            'state': values.get('state') or _('All'),
            'lat': values.get('lat') or '', 'lon': values.get('lon') or '',
            'dist': values.get('dist') or '',
            'filter': values.get('filter') or '',
            'bands': [bands[b] for b in values.get('bands') or []
                      if b in bands],
            'modes': values.get('modes') or [],
            'service': 'gmrs' if service == _('GMRS') else '',
            'service_display': service,
            'fmconv': bool(values.get('fmconv')),
            'openonly': bool(values.get('openonly')),
            'cached': bool(values.get('cached')),
        }


class DMRMARCSource(Source):
    id = 'dmrmarc'
    name = 'DMR-MARC'
    link = 'https://www.dmr-marc.net'
    info = 'DMR-MARC worldwide DMR repeater list.'

    def fields(self, session):
        return [_f('city', _('City')), _f('state', _('State')),
                _f('country', _('Country'))]

    def radio(self):
        return dmrmarc.DMRMARCRadio()


class PrzemiennikiNetSource(Source):
    id = 'przemienniki_net'
    countries = ('Austria', 'Bulgaria', 'Belarus', 'Switzerland',
                 'Czech Republic', 'Germany', 'Denmark', 'Spain', 'Finland',
                 'France', 'Hungary', 'Iceland', 'Italy', 'Lithuania',
                 'Latvia', 'Norway', 'Netherlands', 'Poland', 'Romania',
                 'Russia', 'Sweden', 'Slovenia', 'Slovakia', 'Ukraine',
                 'United Kingdom')
    name = 'przemienniki.net'
    link = 'https://przemienniki.net'

    @property
    def info(self):
        return _('Free, up-to-date database of repeaters in Europe. No '
                 'account is required.')

    def fields(self, session):
        return [
            _f('country', _('Country'), 'select', options=PRZ_NET_COUNTRIES,
               default='es'),
            _f('mode', _('Mode'), 'select',
               options=['FM', 'MOTOTRBO', 'DSTAR', 'C4FM', 'ECHOLINK',
                        'FMLINK', 'APCO25', 'ATV']),
            _f('band', _('Only these bands'), 'multi',
               options=['10m', '4m', '6m', '2m', '70cm', '23cm', '13cm',
                        '3cm'], default=['2m', '70cm']),
            _f('onlyworking', _('Working repeaters only'), 'bool',
               default=True),
            *_location_fields(),
        ]

    def radio(self):
        return przemienniki_net.PrzemiennikiNet()

    def params(self, values, session):
        p = {'country': values.get('country'),
             'band': ','.join(values.get('band') or []),
             'mode': (values.get('mode') or 'FM').lower(),
             'latitude': values.get('lat') or '',
             'longitude': values.get('lon') or '',
             'range': values.get('dist') or ''}
        if values.get('onlyworking'):
            p['onlyworking'] = 'Yes'
        return p


class PrzemiennikiEuSource(Source):
    id = 'przemienniki_eu'
    # A Polish database (SR0-SR9 prefixes) with some neighbours
    countries = ('Poland', 'Czech Republic', 'Slovakia', 'Germany',
                 'Lithuania', 'Ukraine', 'Belarus')
    name = 'przemienniki.eu'
    link = 'https://przemienniki.eu'

    @property
    def info(self):
        return _('Free database of repeaters in Europe. No account is '
                 'required.')

    def fields(self, session):
        return [
            _f('mode', _('Mode'), 'select',
               options=['fm', 'dmr', 'echolink', 'c4fm', 'dstar', 'tetra',
                        'apco25', 'fmlink', 'fmpoland', 'minilink',
                        'extremelink', 'm17']),
            _f('band', _('Only these bands'), 'multi',
               options=['70cm', '2m', '23cm', '10m', '4m', '6m',
                        'crossband'], default=['2m', '70cm']),
            _f('working', _('Working repeaters only'), 'bool', default=True),
            _f('locator', _('QTH locator'), placeholder='IN80dk',
               hint=_('Or use latitude and longitude')),
            *_location_fields(),
        ]

    def radio(self):
        return przemienniki_eu.PrzemiennikiEu()

    def params(self, values, session):
        p = {}
        if values.get('band'):
            p['band'] = ','.join(values['band'])
        if values.get('mode'):
            p['mode'] = values['mode']
        if values.get('working'):
            p['status'] = 'working'
        lat, lon = values.get('lat'), values.get('lon')
        if lat and lon:
            p['coordinates'] = '%s,%s' % (lat, lon)
        elif values.get('locator'):
            p['locator'] = values['locator']
        if (p.get('coordinates') or p.get('locator')) and values.get('dist'):
            p['distance'] = values['dist']
        return p


class Mapy73Source(Source):
    id = 'mapy73pl'
    countries = ('Poland', 'Czech Republic', 'Slovakia', 'Finland',
                 'Sweden', 'Norway', 'Bulgaria', 'Denmark', 'Germany',
                 'Slovenia', 'Iceland')
    name = 'mapy73.pl'
    link = 'https://mapy73.pl'
    info = 'Repeater networks in Poland and other European countries.'

    def fields(self, session):
        return [_f('api_option', _('Network'), 'select',
                   options=[x[1] for x in MAPY73])]

    def radio(self):
        return mapy73pl.Mapy73Pl()

    def params(self, values, session):
        label = values.get('api_option') or MAPY73[0][1]
        return {'api_option': dict((b, a) for a, b in MAPY73).get(label, '')}


class AmsatSource(Source):
    id = 'amsats'
    name = _('Radio Amateur Satellites')
    link = 'https://github.com/palewire/ham-satellite-database'
    info = 'FM and linear amateur satellites (GitHub mirror).'

    def radio(self):
        return amsats.RadioAmateurSatellites()


class SatNOGSSource(Source):
    id = 'satnogs'
    name = 'SatNOGS DB'
    link = 'https://db.satnogs.org'
    info = 'Every satellite transmitter known to SatNOGS.'

    def fields(self, session):
        return [_f('modes', _('Only these modes'), 'multi',
                   options=SATNOGS_MODES, default=['FM'])]

    def radio(self):
        return amsats.SatNOGS()


class RadioReferenceSource(Source):
    id = 'radioreference'
    countries = ('United States',)
    name = 'RadioReference.com'
    link = 'https://www.radioreference.com'
    info = 'Needs a RadioReference premium account. US ZIP codes only here.'

    def fields(self, session):
        return [_f('username', _('Username'),
                   default=session.conf.get('username', 'radioreference')
                   or ''),
                _f('password', _('Password'), 'password'),
                _f('zipcounty', _('US ZIP code'), placeholder='97124')]

    def radio(self):
        from chirp.sources import radioreference
        return radioreference.RadioReferenceRadio()

    def params(self, values, session):
        return {'zipcounty': values.get('zipcounty'), 'country': 'US'}


SOURCES = [RepeaterBookSource(), PrzemiennikiEuSource(),
           PrzemiennikiNetSource(), Mapy73Source(), DMRMARCSource(),
           AmsatSource(), SatNOGSSource(), RadioReferenceSource()]
BY_ID = {s.id: s for s in SOURCES}


def remember(session, source_id, values):
    vals = {k: v for k, v in values.items() if k != 'password'}
    saved = session.pref('source_values', {}) or {}
    saved[source_id] = vals
    session.set_pref('source_values', saved)


def describe(session):
    from chirp.webui import quicksearch
    saved = session.pref('source_values', {}) or {}
    loc = quicksearch.location(session) or {}
    country = loc.get('country') or session.locale_country_name()
    import time
    down = session.pref('source_down', {}) or {}
    out = []
    for s in SOURCES:
        try:
            fields = quicksearch.limit_field_options(s.fields(session),
                                                     session)
            auto = quicksearch.auto_values(s.id, session)
        except Exception as e:
            LOG.warning('Source %s unavailable: %s', s.id, e)
            continue
        values = dict(saved.get(s.id, {}))
        # The location and radio chosen in the top bar win over values
        # typed in an earlier search.
        for k, v in (auto or {}).items():
            if k in ('lat', 'lon', 'dist', 'bands', 'band', 'modes',
                     'country', 'fmconv') or k not in values:
                values[k] = v
        out.append({'id': s.id, 'name': s.name, 'info': s.info,
                    'link': s.link, 'fields': fields, 'values': values,
                    'quick': auto is not None,
                    'located': s.id in quicksearch.LOCATED,
                    'covers': s.countries is None or not country or
                    country in s.countries,
                    'countries': list(s.countries or []),
                    # Failed on its side in the last 3 days
                    'down': (down.get(s.id) or {}).get('why')
                    if time.time() - (down.get(s.id) or {}).get('at', 0)
                    < 3 * 86400 else None})
    # Working sources first
    out.sort(key=lambda x: bool(x['down']))
    return out


class JobStatus(base.QueryStatus):
    def __init__(self, job):
        self.job = job
        self.failed = None

    def send_status(self, status, percent):
        from chirp import chirp_common
        s = chirp_common.Status()
        s.msg, s.cur, s.max = status, percent, 100
        self.job.status(s)

    def send_end(self):
        pass

    def send_fail(self, reason):
        self.failed = reason
