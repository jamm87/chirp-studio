# CHIRP Studio: créditos y procedencia

CHIRP Studio es una interfaz nueva para [CHIRP](https://www.chirpmyradio.com),
el programa libre para programar radios. No es una versión oficial del
proyecto CHIRP. El nombre "CHIRP" es el de ese proyecto; aquí se usa solo para
decir sobre qué está construido.

## Lo que viene de CHIRP

CHIRP lo empezó Dan Smith (KK7DS) y lo escriben los colaboradores de CHIRP,
muchos de ellos radioaficionados que escribieron el driver de su propia radio.
CHIRP Studio usa sin cambios:

| Parte | Módulos de CHIRP |
|---|---|
| Drivers de cada radio, clonado y radios en vivo | `chirp/drivers/*`, `chirp/directory.py`, `chirp/wxui/radiothread.py` |
| Modelo de memorias y comprobaciones | `chirp/chirp_common.py` (`validate_memory`, `Memory`, `RadioFeatures`) |
| Ajustes de radio | `chirp/settings.py` |
| Planes de bandas y ediciones automáticas | `chirp/bandplan*.py` |
| Importar memorias entre radios | `chirp/import_logic.py` |
| Bases de datos en línea (RepeaterBook, przemienniki…) | `chirp/sources/*` |
| Listas de serie (PMR446, marina, canales de llamada…) | `chirp/stock_configs/*` |
| Formatos de imagen y CSV | `chirp/drivers/generic_csv.py` y los drivers |
| Configuración y contraseñas | `chirp/wxui/config.py` |

Algunas funciones están en módulos de CHIRP que importan wx. Se han portado a
`chirp/webui` sin wx, y cada una cita en un comentario la función original:

| Módulo de CHIRP Studio | Portado de |
|---|---|
| `memops.py` | `chirp/wxui/memedit.py` (valores por defecto, insertar, borrar, mover, ordenar, copiar y pegar, exportar) |
| `memquery.py` | `chirp/wxui/memquery.py` (lenguaje de filtro) |
| `radio_io.py` | `chirp/wxui/clone.py` (puertos serie, lista de modelos, descarga y subida) |
| `bugreport.py` | `chirp/wxui/bugreport.py` |
| `printing.py` | sustituye a `chirp/wxui/printing.py` |
| copia de seguridad, abrir archivo, listas de serie | `chirp/wxui/main.py` |

## Lo que añade CHIRP Studio

La interfaz web (`chirp/webui/static`), el servidor local, la biblioteca de
frecuencias (CSV, Excel y enlaces, con las listas abiertas de Radio España de serie), Identificar, las búsquedas rápidas
cerca de ti, los niveles de interfaz (Simple y Pro) y los estilos.

## Dónde informar de un problema

- **La radio no descarga o no sube, o un ajuste sale mal**: es el driver de
  CHIRP. Informa al [proyecto CHIRP](https://www.chirpmyradio.com/projects/chirp/issues)
  con un informe de error (menú Ayuda > Preparar un informe de error).
- **Problemas de la interfaz**: no son de CHIRP. No los envíes a su gestor de
  incidencias.

## Licencia

Como CHIRP, CHIRP Studio es software libre bajo la
[GNU General Public License v3](https://www.gnu.org/licenses/gpl-3.0.html) o
posterior (ver `COPYING` en la raíz del repositorio). Cada archivo de
`chirp/webui` lleva la cabecera de la licencia. Si distribuyes CHIRP Studio,
distribuye también su código fuente con la misma licencia (ver
`DISTRIBUTION.md`).

Dependencias opcionales: [pywebview](https://pywebview.flowrl.com) (BSD) para
la ventana de escritorio.
