// CHIRP Studio, an interface for CHIRP. Copyright 2026 CHIRP contributors.
// SPDX-License-Identifier: GPL-3.0-or-later
// Interface language. The UI is written in English; for Spanish, a
// translator swaps known texts as they appear in the page (text nodes and
// title/placeholder/aria-label attributes). Radio data in the memory table
// and library names are never touched.
import { pref } from './store.js';

const ES = {
  // shell
  'Home': 'Inicio', 'Radios': 'Radios', 'Recent': 'Recientes', 'Library': 'Biblioteca', 'Help': 'Ayuda',
  'Get frequencies': 'Conseguir frecuencias', 'Your lists': 'Tus listas', 'Public databases': 'Bases públicas',
  'Ready-made lists': 'Listas de serie', 'Frequency library': 'Biblioteca de frecuencias',
  'Library settings': 'Ajustes de la biblioteca', 'Library settings…': 'Ajustes de la biblioteca…',
  'Nothing open yet': 'Nada abierto todavía', 'No recent files': 'Sin archivos recientes',
  'Online sources': 'Fuentes online', 'Show online sources': 'Mostrar fuentes online', 'Show ready-made lists': 'Mostrar listas de serie',
  'Stock configs': 'Listas de serie', 'Menu': 'Menú', 'unavailable': 'no disponible',
  // interface setup
  'Welcome to CHIRP Studio': 'Te damos la bienvenida a CHIRP Studio', 'Interface': 'Interfaz', 'Choose what you want to see. You can change it any time from': 'Elige qué quieres ver. Puedes cambiarlo cuando quieras desde',
  ', at the bottom left.': ', abajo a la izquierda.', 'How much to show': 'Cuánto mostrar', 'In the sidebar': 'En la barra lateral', 'Style': 'Estilo',
  'Simple': 'Simple', 'Standard': 'Estándar', 'Pro': 'Pro',
  'The essentials: frequency, name, duplex, tone, mode and power. Good for listening and the usual repeaters.': 'Lo esencial: frecuencia, nombre, dúplex, tono, modo y potencia. Para escuchar y los repetidores de siempre.',
  'Everything: your frequency lists and library, public databases, ready-made lists, banks, band plan and automatic edits, every tone field and the developer tools.': 'Todo: tus listas y la biblioteca de frecuencias, bases públicas, listas de serie, bancos, plan de bandas y ediciones automáticas, todos los campos de tono y las herramientas de desarrollo.',
  'None of these costs anything: they only change how much the screen shows. Your memories keep every field either way.': 'Ninguno cuesta nada: solo cambian cuánto se ve en pantalla. Tus memorias conservan todos los campos igualmente.',
  'Search box in the top bar (Ctrl K always works)': 'Buscador de la barra superior (Ctrl K funciona siempre)', 'Recent files': 'Archivos recientes', 'High contrast': 'Alto contraste',
  'Black, white and greys with an amber accent.': 'Negro, blanco y grises con acento ámbar.',
  'Black text, strong borders and a thicker focus ring.': 'Texto negro, bordes marcados y un foco más grueso.',
  'Set my location next, so public databases search around me': 'Indicar mi ubicación a continuación, para que las bases públicas busquen a mi alrededor',
  'Skip, use Pro': 'Omitir, usar Pro', 'Start': 'Empezar',
  'Interface: how much to show, sidebar, style…': 'Interfaz: cuánto mostrar, barra lateral, estilo…', 'More columns in Pro (Interface)': 'Más columnas en Pro (Interfaz)',
  // CHIRP credit and the Simple home
  'Built on': 'Basado en', 'CHIRP Studio runs on CHIRP: its radio drivers, checks and file formats': 'CHIRP Studio funciona sobre CHIRP: sus drivers de radio, comprobaciones y formatos de archivo',
  'Built on CHIRP.': 'Basado en CHIRP.',
  'Every radio driver, the memory checks, band plans, ready-made lists and file formats come from CHIRP, the free radio programming software by Dan Smith and the CHIRP contributors.': 'Los drivers de cada radio, las comprobaciones de memorias, los planes de bandas, las listas de serie y los formatos de archivo vienen de CHIRP, el programa libre para programar radios de Dan Smith y los colaboradores de CHIRP.',
  'About CHIRP Studio and CHIRP': 'Acerca de CHIRP Studio y CHIRP',
  "See what each radio holds, give its frequencies a name and let the databases suggest names for the ones you don't recognise.": 'Mira qué tiene cada radio, pon nombre a sus frecuencias y deja que las bases de datos propongan nombres para las que no reconozcas.',
  
  'Open a saved radio': 'Abrir una radio guardada', 'A radio file (.img) you saved before.': 'Un archivo de radio (.img) que guardaste antes.',
  'Check names': 'Revisar nombres', 'Suggest names from your lists and the channel plans': 'Propone nombres a partir de tus listas y los planes de canales',
  'Need lists, public databases or banks? Choose': '¿Necesitas listas, bases públicas o bancos? Elige', 'in Interface.': 'en Interfaz.',
  'without a name': 'sin nombre', 'Name from the databases': 'Nombrar con las bases de datos',
  'CHIRP, the project behind it': 'CHIRP, el proyecto detrás', 'CHIRP website': 'Web de CHIRP', 'CHIRP source code': 'Código fuente de CHIRP',
  'Just your radios: see what they hold, name the frequencies and let the databases suggest names. The essential columns only.': 'Solo tus radios: mira qué tienen, pon nombre a las frecuencias y deja que las bases de datos propongan nombres. Solo las columnas esenciales.',
  // start-up screen and the radio drawing
  'The channels of your radio: read them, give them names and save them back.': 'Los canales de tu walkie: léelos, ponles nombre y guárdalos de vuelta.',
  'Version': 'Versión', 'Built on': 'Basado en', 'Licence': 'Licencia', 'Loading radio drivers…': 'Cargando drivers de radio…', 'Ready': 'Listo',
  'Not an official CHIRP release': 'No es una versión oficial de CHIRP',
  'Connect your radio with its programming cable and choose': 'Conecta tu radio con su cable de programación y elige',
  '. Its channels and settings appear here. Your radio does not change, and a copy is kept.': '. Sus canales y ajustes aparecerán aquí. Tu radio no cambia, y se guarda una copia.',
  // identify from a selection
  'Change the selection': 'Cambiar la selección', 'The memories you selected in the table are ticked and listed first.': 'Las memorias que seleccionaste en la tabla están marcadas y salen las primeras.',
  'Change': 'Cambiar', 'Done': 'Hecho',
  // problems and their fixes
  'Problem': 'Problema', 'Show every memory to fix': 'Ver todas las memorias por arreglar',
  'not saved': 'sin guardar', 'Open the copy that was sent': 'Abrir la copia enviada',
  'Back': 'Atrás', 'Examples:': 'Ejemplos:', 'Filter memories': 'Filtrar memorias', 'Save a copy now': 'Guardar una copia ahora', 'When the reading ends, use': 'Cuando acabe la lectura, usa', 'on the radio page.': 'en la página de la radio.',
  'A closing quote is missing': 'Falta cerrar las comillas', 'This filter is not complete or not valid': 'Este filtro está incompleto o no es válido',
  'Search and commands': 'Buscar y comandos', 'Search models': 'Buscar modelo', 'Radio models': 'Modelos de radio', 'Show the memories without a name': 'Ver las memorias sin nombre', 'Unnamed': 'Sin nombre',
  'Select two or more memories first': 'Selecciona antes dos o más memorias', 'Every memory has a name.': 'Todas las memorias tienen nombre.',
  'Save what the radio holds first': 'Guardar antes lo que tiene la radio',
  'Reads the whole radio before writing, so it takes longer. If it cannot be read, nothing is written. Untick it if your radio has to be put in clone mode by hand for each transfer.': 'Lee la radio entera antes de escribir, así que tarda más. Si no se puede leer, no se escribe nada. Desmárcalo si tu radio hay que ponerla a mano en modo clonación en cada transferencia.',
  'Nothing was written to the radio.': 'No se ha escrito nada en la radio.', 'What it holds could not be saved first. You can try again, or untick that option before saving to the radio.': 'No se pudo guardar antes lo que tiene. Puedes reintentarlo o desmarcar esa opción antes de guardar en la radio.',
  'Step 1 of 2: saving what the radio holds': 'Paso 1 de 2: guardando lo que tiene la radio', 'Step 2 of 2: writing to the radio': 'Paso 2 de 2: escribiendo en la radio', 'Open that copy': 'Abrir esa copia',
  'Repeated': 'Repetidas', 'Same frequency as': 'Misma frecuencia que', 'Show every repeated frequency': 'Ver todas las frecuencias repetidas', 'No repeated frequencies.': 'No hay frecuencias repetidas.', 'Memories on the same frequency, even with different names': 'Memorias en la misma frecuencia, aunque tengan distinto nombre',
  'different': 'cambia', 'same settings': 'mismos ajustes', 'transmit': 'transmisión', 'tone': 'tono', 'mode': 'modo', 'is already in': 'ya está en', 'Show them': 'Verlas',
  'Select every memory shown': 'Seleccionar todas las memorias que se ven',
  // library without Notion: defaults, template, guide
  'Default': 'Predeterminado', 'Not a file or a web link: %s': 'No es un archivo ni un enlace web: %s',
  'Your frequency library is empty': 'Tu biblioteca de frecuencias está vacía',
  'It holds the frequencies you might want on your radios: from a list you keep, or from the open Radio España lists. CHIRP Studio shows only those your radio can use and, if you set where you are, those for your area.': 'Guarda las frecuencias que puedes querer en tus radios: de una lista tuya o de las listas abiertas de Radio España. CHIRP Studio muestra solo las que tu radio puede usar y, si indicas dónde estás, las de tu zona.',
  'Add the Radio España lists': 'Añadir las listas de Radio España', 'Make your list from the template': 'Hacer tu lista con la plantilla', 'Add a file or a link': 'Añadir un archivo o un enlace',
  'Add your own frequencies:': 'Añade tus propias frecuencias:', 'make your list from the template': 'haz tu lista con la plantilla', 'From the open project': 'Del proyecto abierto',
  'A list is a spreadsheet on this computer (CSV or Excel) or a link to a CSV, Excel or JSON file on the web. CHIRP Studio reads the columns by their names (Frequency, Name, Mode, Offset, Tone, Comment… in English or Spanish).': 'Una lista es una hoja de cálculo en este ordenador (CSV o Excel) o un enlace a un CSV, Excel o JSON en la web. CHIRP Studio reconoce las columnas por su nombre (Frecuencia, Nombre, Modo, Desplazamiento, Tono, Comentario… en español o inglés).',
  'No list yet?': '¿Aún no tienes lista?', 'Download the template and see how to fill it': 'Descarga la plantilla y mira cómo rellenarla', 'File or web link': 'Archivo o enlace web',
  'Radio España list (JSON)': 'Lista de Radio España (JSON)', 'URE repeaters (JSON)': 'Repetidores URE (JSON)',
  'Save as my list…': 'Guardar como mi lista…', 'Open library': 'Abrir biblioteca',
  'New users start with the open Radio España lists.': 'De serie trae las listas abiertas de Radio España.',
  // about
  'About CHIRP Studio': 'Acerca de CHIRP Studio', 'CHIRP Studio: a new interface for CHIRP': 'CHIRP Studio: una nueva interfaz para CHIRP',
  'A new interface for CHIRP, the free radio programming software.': 'Una nueva interfaz para CHIRP, el programa libre para programar radios.',
  'Every radio driver, the memory checks and the file formats are CHIRP\'s own; CHIRP Studio adds the interface: the library, sources, Identify and the rest of what you see.': 'Los drivers de cada radio, las comprobaciones de memorias y los formatos de archivo son de CHIRP; CHIRP Studio añade la interfaz: la biblioteca, las fuentes, Identificar y el resto de lo que ves.',
  'Free software under the': 'Software libre bajo la', 'GNU General Public License v3': 'Licencia Pública General de GNU v3',
  ', like CHIRP. You can use, study, share and change it; if you share it, share the source code too under the same licence.': ', como CHIRP. Puedes usarlo, estudiarlo, compartirlo y modificarlo; si lo compartes, comparte también el código fuente con la misma licencia.',
  'Not an official release of the CHIRP project. CHIRP:': 'No es una versión oficial del proyecto CHIRP. CHIRP:',
  // library sources, read-only ready-made lists
  'A GitHub link like': 'Un enlace de GitHub como', 'works as it is. Files on this computer are read again each time you update the library, so you can keep editing them in Excel.': 'funciona tal cual. Los archivos de este ordenador se vuelven a leer cada vez que actualizas la biblioteca, así que puedes seguir editándolos en Excel.',
  'Your frequency lists': 'Tus listas de frecuencias', 'Add a file from this computer…': 'Añadir un archivo de este ordenador…', 'Add a link': 'Añadir un enlace', 'Save and update': 'Guardar y actualizar', 'Name (optional)': 'Nombre (opcional)',
  'File or link': 'Archivo o enlace', 'Detect automatically': 'Detectar automáticamente', 'Spreadsheet (columns by name)': 'Hoja de cálculo (columnas por nombre)', 'CHIRP CSV columns': 'Columnas del CSV de CHIRP',
  'Files on this computer are read again each time you update the library, so you can keep editing them in Excel.': 'Los archivos de este ordenador se vuelven a leer cada vez que actualizas la biblioteca, así que puedes seguir editándolos en Excel.',
  'The library is empty. Add a spreadsheet (CSV or Excel) or a link in Library settings.': 'La biblioteca está vacía. Añade una hoja de cálculo (CSV o Excel) o un enlace en Ajustes de la biblioteca.',
  'Lists you keep yourself: a CSV or Excel file, a link to one (GitHub works). Your own data, not an official register.': 'Listas que mantienes tú: un CSV o Excel, un enlace a uno (sirve GitHub). Son tus datos, no un registro oficial.',
  'Ready-made lists': 'Listas de serie', 'Read-only ready-made list': 'Lista de serie de solo lectura', 'Save as my list…': 'Guardar como lista propia…', 'Close list': 'Cerrar lista',
  'Frequencies': 'Frecuencias', 'frequencies': 'frecuencias', 'Ready-made list (read-only)': 'Lista de serie (solo lectura)',
  'A reference list that comes with CHIRP. Copy what you want into a radio, or save it as your own list to change it.': 'Una lista de referencia que viene con CHIRP. Copia lo que quieras en una radio, o guárdala como lista propia para modificarla.',
  'This ready-made list is read-only. Copy rows into a radio, or save it as your own list (button at the top) to change it.': 'Esta lista de serie es de solo lectura. Copia filas en una radio, o guárdala como lista propia (botón de arriba) para modificarla.',
  'Read-only ready-made list. Copy this memory into a radio, or save the list as your own to change it.': 'Lista de serie de solo lectura. Copia esta memoria en una radio, o guarda la lista como propia para modificarla.',
  'Read-only search result. Copy this memory into a radio to use it.': 'Resultado de búsqueda de solo lectura. Copia esta memoria en una radio para usarla.',
  ' Saved as your own list. You can edit it now.': ' Guardada como lista propia. Ya puedes modificarla.', 'Saved as your own list. You can edit it now.': 'Guardada como lista propia. Ya puedes modificarla.',
  // sidebar hierarchy, aliases, bulk edit
  'Tour closed. Take it again any time from Tour of the app, bottom left.': 'Recorrido cerrado. Puedes repetirlo cuando quieras desde Tour por la aplicación, abajo a la izquierda.',
  'Your radios': 'Tus radios', 'All radios': 'Todas las radios', 'My radios': 'Mis radios', 'Open lists': 'Listas abiertas', 'Read your radio or open a file': 'Lee tu radio o abre un archivo',
  'Read a radio, open or create': 'Leer una radio, abrir o crear', 'Radio settings': 'Ajustes de la radio', 'Fold': 'Plegar', 'Unfold': 'Desplegar',
  'Search results (read-only)': 'Resultados de búsqueda (solo lectura)', 'Choose which ones to show': 'Elegir cuáles mostrar',
  'Choose which public databases to show': 'Elegir qué bases públicas mostrar', 'Show in the sidebar': 'Mostrar en la barra lateral',
  'Tour of the app': 'Tour por la aplicación', 'Name this radio…': 'Poner nombre a esta radio…', 'Name this radio': 'Poner nombre a esta radio', 'Save name': 'Guardar nombre',
  'Save this radio to a file first; the name is kept with the file.': 'Guarda primero esta radio en un archivo; el nombre se guarda con el archivo.',
  'Edit': 'Editar', 'Choose a new value only for what you want to change. The rest stays as it is in each memory.': 'Elige un valor nuevo solo para lo que quieras cambiar. Lo demás se queda como está en cada memoria.',
  'Keep (different values)': 'Mantener (valores distintos)', 'Select two or more memories to edit them together': 'Selecciona dos o más memorias para editarlas a la vez',
  'Nothing to edit together for this radio': 'En esta radio no hay campos que editar a la vez', 'Search again': 'Buscar otra vez',
  'Your own frequency lists, filtered for the radio you choose.': 'Tus propias listas de frecuencias, filtradas para la radio que elijas.',
  'Working with': 'Trabajando con', 'Near': 'Cerca de', 'Only what fits': 'Solo compatibles', 'Only compatible': 'Solo compatibles',
  'No session radio': 'Sin radio de sesión', 'Set location': 'Indicar ubicación',
  'The radio you are working with. The library shows only frequencies it can use.': 'La radio con la que trabajas. La biblioteca solo muestra frecuencias que puede usar.',
  'Where you are. The library shows only frequencies for your area.': 'Dónde estás. La biblioteca solo muestra frecuencias de tu zona.',
  'On: online searches, results and the library show only what your radio can use. Off: show everything.': 'Activado: las búsquedas online, sus resultados y la biblioteca solo muestran lo que tu radio puede usar. Desactivado: se ve todo.',
  'Search and commands': 'Buscar y comandos', 'Change theme': 'Cambiar tema', 'Fit the session radio': 'Caben en la radio de sesión',
  // home
  'Program your radio': 'Programa tu radio',
  'Read your radio to start, or open a saved file.': 'Lee tu radio para empezar, o abre un archivo guardado.',
  'New here? Take the 2-minute tour of the interface': '¿Primera vez? Haz el recorrido de 2 minutos por la interfaz',
  'Read my radio': 'Leer mi radio', 'Brings in its channels and settings over the cable. Your radio does not change.': 'Trae sus canales y ajustes por el cable. Tu radio no cambia.',
  'Open file': 'Abrir archivo', 'A radio image (.img) or a CHIRP CSV.': 'Una imagen de radio (.img) o un CSV de CHIRP.',
  'New file': 'Archivo nuevo', 'An empty CSV to collect memories and paste into any radio later.': 'Un CSV vacío para reunir memorias y pegarlas luego en cualquier radio.',
  'Open now': 'Abiertos ahora', 'Recent files': 'Archivos recientes', 'Not saved yet': 'Sin guardar todavía',
  'Where frequencies come from': 'De dónde salen las frecuencias',
  'RepeaterBook, przemienniki, satellites… searched near you, from the sidebar.': 'RepeaterBook, przemienniki, satélites… buscados cerca de ti desde la barra lateral.',
  'Lists that come with CHIRP (PMR446, marine, calling channels). Open one and copy what you need.': 'Listas que trae CHIRP (PMR446, marina, canales de llamada). Abre una y copia lo que necesites.',
  'Other countries ·': 'Otros países ·', 'Open, read or create': 'Abrir, leer o crear',
  // radio header
  'Read radio': 'Leer radio', 'Save to radio': 'Guardar en la radio', 'Save': 'Guardar', 'Identify': 'Identificar', 'Add from library': 'Añadir desde biblioteca',
  'Search online': 'Buscar online', 'More actions': 'Más acciones', 'Save as, import, export, print…': 'Guardar como, importar, exportar, imprimir…',
  'Automatic edits': 'Ajustes automáticos', 'Automatic edits:': 'Ajustes automáticos:',
  'Fill in repeater offsets, steps and modes from the band plan when you type a frequency': 'Rellena desplazamientos de repetidor, pasos y modos según el plan de bandas al escribir una frecuencia',
  'Band plan': 'Plan de bandas', 'Band plan:': 'Plan de bandas:', 'Band plan used for automatic edits': 'Plan de bandas para los ajustes automáticos', 'Band plan for automatic edits': 'Plan de bandas para los ajustes automáticos',
  'Bands': 'Bandas', 'Modes': 'Modos', 'Names up to': 'Nombres de hasta', 'characters': 'caracteres',
  'Memories': 'Memorias', 'Settings': 'Ajustes', 'Banks': 'Bancos', 'Unsaved changes': 'Cambios sin guardar',
  'Memories in this radio': 'Memorias de esta radio',
  // menus
  'Save as…': 'Guardar como…', 'Save as': 'Guardar como', 'Import from another file…': 'Importar de otro archivo…', 'Export to CSV…': 'Exportar a CSV…',
  'Print…': 'Imprimir…', 'Print': 'Imprimir', 'Prepare a bug report…': 'Preparar informe de fallo…', 'Prepare a bug report': 'Preparar informe de fallo',
  'Reload from disk': 'Recargar del disco', 'Close': 'Cerrar', 'Read again from the radio': 'Leer de nuevo de la radio',
  'Memories read again from the radio': 'Memorias leídas de nuevo de la radio',
  'CHIRP documentation': 'Documentación de CHIRP', 'Supported radios': 'Radios compatibles', 'Keyboard shortcuts': 'Atajos de teclado',
  'Take the tour of the interface': 'Hacer el recorrido por la interfaz', 'Take the tour': 'Hacer el recorrido',
  // view bar / table
  'All slots': 'Todas', 'In use': 'En uso', 'Sort': 'Ordenar', 'Columns': 'Columnas', 'Undo': 'Deshacer', 'Redo': 'Rehacer', 'New': 'Nueva',
  'Filter… e.g. freq<144,148>': 'Filtrar… p. ej. freq<144,148>', 'Filter. Plain text or CHIRP queries': 'Filtro: texto libre o consultas de CHIRP',
  'Memories this radio would reject or change': 'Memorias que esta radio rechazaría o cambiaría', 'Clear sort': 'Quitar orden',
  'Set by the Only compatible switch at the top': 'Lo decide el interruptor «Solo compatibles» de arriba',
  'Choose your radio to hide what does not fit': 'Elige tu radio para ocultar lo que no cabe',
  'This view is sorted. Drag-to-move is paused so slot numbers stay where they are.': 'La vista está ordenada. Arrastrar está en pausa para que los números de posición no cambien.',
  'No memories match this filter.': 'Ninguna memoria coincide con el filtro.', 'No problems. Every memory is valid for this radio.': 'Sin problemas: todas las memorias valen para esta radio.',
  'No memories yet.': 'Todavía no hay memorias.', 'No memories here.': 'Aquí no hay memorias.',
  'Frequency': 'Frecuencia', 'Name': 'Nombre', 'Duplex': 'Dúplex', 'Offset': 'Shift', 'Tone mode': 'Modo tono', 'Tone': 'Tono',
  'Mode': 'Modo', 'Power': 'Potencia', 'Skip': 'Escaneo', 'Comment': 'Comentario', 'Tuning step': 'Paso', 'TX frequency': 'Frecuencia TX',
  'TX tone': 'Tono TX', 'Tone squelch': 'Tono de silenciador', 'DTCS code': 'Código DTCS', 'RX DTCS code': 'Código DTCS RX',
  'DTCS polarity': 'Polaridad DTCS', 'DTCS pol.': 'Pol. DTCS', 'Cross mode': 'Modo cruzado', 'Slot number': 'Número de posición',
  'Empty · type a frequency': 'Vacía · escribe una frecuencia', 'Empty slot': 'Posición vacía', 'Empty': 'Vacía',
  'Drag to move · click for options': 'Arrastra para mover · clic para opciones', 'Open details': 'Ver detalles', 'Open memory details': 'Ver detalles de la memoria',
  'Compact rows': 'Filas compactas', 'Toggle compact rows': 'Alternar filas compactas', 'Toggle TX frequency column': 'Alternar columna de frecuencia TX',
  'TX frequency instead of duplex/offset': 'Frecuencia TX en vez de dúplex/desplazamiento',
  'By frequency': 'Por frecuencia', 'By frequency, descending': 'Por frecuencia, descendente', 'By name': 'Por nombre',
  'Insert empty slot above': 'Insertar posición vacía encima', 'Insert empty slot below': 'Insertar posición vacía debajo', 'Insert below': 'Insertar debajo',
  'Insert a memory below': 'Insertar una memoria debajo', 'Duplicate': 'Duplicar', 'Delete': 'Borrar', 'Delete and shift block up': 'Borrar y subir el bloque',
  'Delete and shift all up': 'Borrar y subir todo', 'Paste here': 'Pegar aquí', 'Copy': 'Copiar', 'Cut': 'Cortar', 'Copy portable': 'Copiar portable',
  'Identify this frequency…': 'Identificar esta frecuencia…', 'Move up': 'Subir', 'Move down': 'Bajar', 'Up': 'Arriba', 'Cluster': 'Agrupar', 'Cluster together': 'Agrupar',
  'Cluster selected together': 'Agrupar las seleccionadas', 'Renumber': 'Renumerar', 'Renumber by frequency': 'Renumerar por frecuencia',
  'Renumber by name': 'Renumerar por nombre', 'Renumber all by frequency': 'Renumerar todo por frecuencia', 'Renumber memories in this order': 'Renumerar en este orden',
  'Export': 'Exportar', 'Export CSV': 'Exportar CSV', 'Clear selection': 'Quitar selección', 'Selected:': 'Seleccionadas:', 'Selected': 'Seleccionadas',
  'Copy into a radio': 'Copiar a una radio', 'Copy all shown into a radio': 'Copiar todo lo mostrado a una radio',
  'Moving is paused while the view is sorted. Clear the sort first.': 'Mover está en pausa con la vista ordenada. Quita el orden primero.',
  'This slot is empty. Enter a frequency to create a memory.': 'Esta posición está vacía. Escribe una frecuencia para crear una memoria.',
  'This field is fixed by the radio for this memory': 'La radio fija este campo en esta memoria', 'Fixed by the radio': 'Fijado por la radio',
  'Not set on this radio': 'No definido en esta radio', 'Choose a tone mode first': 'Elige primero un modo de tono',
  'Enter a frequency in MHz, like 145.500': 'Escribe una frecuencia en MHz, como 145.500', 'Transmits on': 'Transmite en', 'Does not transmit': 'No transmite',
  'Valid for': 'Válido para', 'Simplex': 'Símplex', 'Split': 'Separada', 'TX off': 'Sin TX', 'None': 'Ninguno', 'Priority': 'Prioridad',
  'Memory': 'Memoria', 'Memory #': 'Memoria #', 'Raw memory #': 'Memoria en bruto #', 'Next memory': 'Memoria siguiente', 'Previous memory': 'Memoria anterior',
  'Go to memory': 'Ir a la memoria', 'Go to memory…': 'Ir a la memoria…', 'Every memory is in use': 'Todas las memorias están en uso',
  'Read-only search results': 'Resultados de búsqueda (solo lectura)', 'Results': 'Resultados', 'Close results': 'Cerrar resultados', 'Change search': 'Cambiar búsqueda',
  'Results open as a read-only list you can copy into a radio.': 'Los resultados se abren como una lista de solo lectura que puedes copiar a una radio.',
  'Does not fit': 'No cabe', 'Not compatible': 'No compatible',
  // library
  'Not set up': 'Sin configurar', 'Update the library from its sources': 'Actualizar la biblioteca desde sus fuentes', 'Sync': 'Sincronizar',
  'Change': 'Cambiar', 'Choose radio': 'Elegir radio', 'No session radio, so frequencies are not checked against a radio.': 'No hay radio de sesión, así que no se comprueba si las frecuencias caben.',
  'Set where you are to see only the frequencies for your area': 'Indica dónde estás para ver solo las frecuencias de tu zona',
  'To see them anyway, turn off': 'Para verlas igualmente, desactiva', 'at the top.': 'arriba.',
  'Read your radio or open a file to add these frequencies to it.': 'Lee tu radio o abre un archivo para añadirle estas frecuencias.',
  'Search name, frequency, tag': 'Buscar nombre, frecuencia, etiqueta', 'Group by': 'Agrupar por',
  'Category': 'Categoría', 'Area': 'Zona', 'Band': 'Banda', 'Status': 'Estado', 'No grouping': 'Sin agrupar', 'Source': 'Fuente', 'Other': 'Otros',
  'Loading…': 'Cargando…',
  'Add': 'Añadir', 'Clear': 'Quitar', 'RX only': 'Solo RX', 'Stored as': 'Se guarda como', 'Already on the radio in #': 'Ya está en la radio en #',
  'Open a radio first': 'Abre primero una radio', 'Library settings saved': 'Ajustes de la biblioteca guardados',
  'Lists': 'Listas', 'Add list': 'Añadir lista', 'Integration token': 'Token de integración', 'Save and sync': 'Guardar y sincronizar', 'Cancel': 'Cancelar',
  'List name': 'Nombre de la lista', 'Link': 'Enlace', 'Layout': 'Formato', 'Remove': 'Quitar', 'Saved. Leave empty to keep it': 'Guardado. Déjalo vacío para conservarlo', 'work as they are. Public links need nothing else.': 'funcionan tal cual. Los enlaces públicos no necesitan nada más.',
  'GitHub links like': 'Los enlaces de GitHub como',
  'Repeaters JSON (URE)': 'JSON de repetidores (URE)',
  'Updating the library…': 'Actualizando la biblioteca…', 'Update the frequency library': 'Actualizar la biblioteca de frecuencias', 'Open frequency library': 'Abrir biblioteca de frecuencias',
  // location
  'Where are you?': '¿Dónde estás?', 'Use my current location': 'Usar mi ubicación actual', 'Locating…': 'Localizando…', 'Latitude': 'Latitud', 'Longitude': 'Longitud',
  'Place': 'Lugar', 'Within': 'En un radio de', 'Coordinates': 'Coordenadas', 'Save location': 'Guardar ubicación', 'Your area': 'Tu zona', 'My area': 'Mi zona',
  'Pick an area': 'Elige una zona', 'Pick your area or enter coordinates.': 'Elige tu zona o escribe coordenadas.', 'e.g. Madrid': 'p. ej. Madrid',
  'Enter latitude and longitude': 'Escribe latitud y longitud', 'Enter both latitude and longitude, in decimal degrees.': 'Escribe latitud y longitud en grados decimales.',
  'Could not get your location. Type the coordinates.': 'No se pudo obtener tu ubicación. Escribe las coordenadas.', 'Permission denied. Type the coordinates.': 'Permiso denegado. Escribe las coordenadas.',
  'Not available here. Type the coordinates.': 'No disponible aquí. Escribe las coordenadas.', 'Entries with coordinates are filtered by distance.': 'Las entradas con coordenadas se filtran por distancia.',
  'Location filter off. The library shows every area.': 'Filtro de ubicación desactivado. La biblioteca muestra todas las zonas.',
  'Zones from the Zone column of your lists. Pick the ones you are in or can reach.': 'Zonas de la columna Zona de tus listas. Elige en las que estás o a las que llegas.',
  'Set my location…': 'Indicar mi ubicación…', 'Tell CHIRP where you are, then': 'Dile a CHIRP dónde estás y',
  'CHIRP shows the library frequencies for your area, so you only add what you can actually hear or use from there.': 'CHIRP muestra las frecuencias de tu zona, para que solo añadas lo que de verdad puedes oír o usar desde allí.',
  'Spain': 'España', 'France': 'Francia', 'Germany': 'Alemania', 'Italy': 'Italia', 'Portugal': 'Portugal', 'United Kingdom': 'Reino Unido', 'United States': 'Estados Unidos', 'Country': 'País',
  // session radio / transfers
  'Which radio are you working with?': '¿Con qué radio trabajas?', 'Search models': 'Buscar modelos', 'Used recently': 'Usadas recientemente',
  'No model matches. Try the vendor name.': 'Ningún modelo coincide. Prueba con la marca.', 'Skip, show everything': 'Omitir y ver todo', 'Choose session radio…': 'Elegir radio de sesión…',
  'CHIRP shows only the library frequencies this radio can use: its bands, modes, tones and name length. You can change it any time from the top bar.': 'CHIRP solo muestra las frecuencias que esta radio puede usar: sus bandas, modos, tonos y largo del nombre. Puedes cambiarla cuando quieras desde la barra superior.',
  'Cable detected on': 'Cable detectado en', '. Pick the radio and you can read it straight away.': '. Elige la radio y podrás leerla enseguida.',
  'Read your radio now?': '¿Leemos tu radio ahora?', 'Not now': 'Ahora no', 'Read my radio…': 'Leer mi radio…',
  'Radio model': 'Modelo de radio', 'Cable / port': 'Cable / puerto', 'No serial ports found': 'No se encontraron puertos serie',
  'Is your cable not listed?': '¿No aparece tu cable?', 'Look again': 'Buscar otra vez', 'Still no cable found': 'Sigue sin aparecer ningún cable', 'Cable help': 'Ayuda con el cable', 'No serial ports found. Connect the cable': 'No se encontraron puertos serie. Conecta el cable',
  'Push the plug all the way into the radio. With many radios it needs a firm push.': 'Mete la clavija hasta el fondo en la radio. En muchas radios hay que apretar con fuerza.',
  'Plug the cable straight into the computer, not into a hub.': 'Enchufa el cable directamente al ordenador, no a un hub.',
  'Wait a minute with internet on: Windows often installs the driver by itself.': 'Espera un minuto con internet: muchas veces Windows instala el driver solo.',
  'The driver depends on the chip in the cable. Windows and macOS usually have it already. If yours is missing, get it from the maker of the chip:': 'El driver depende del chip que lleve el cable. Windows y macOS suelen tenerlo ya. Si te falta, descárgalo de la web del fabricante del chip:',
  'Linux already includes the cable drivers. If the port is listed but cannot be opened, add your user to the dialout group and sign in again.': 'Linux ya incluye los drivers de los cables. Si el puerto aparece pero no se puede abrir, añade tu usuario al grupo dialout y vuelve a iniciar sesión.',
  'Cable chips that are cheap copies are a common cause of trouble.': 'Los cables con chips copiados dan muchos problemas.', 'CHIRP’s cable guide': 'Guía de cables de CHIRP (en inglés)',
  'Install the driver, unplug the cable and plug it in again.': 'Instala el driver, desenchufa el cable y vuelve a enchufarlo.',
  'It is often a copy of the Prolific chip, which recent drivers reject. The surest fix is a cable with an FTDI or CH340 chip.': 'Suele ser una copia del chip de Prolific, que los drivers recientes rechazan. Lo más seguro es usar un cable con chip FTDI o CH340.',
  'Unplug it and try another USB port. If it stays the same, reinstall the driver.': 'Desenchúfalo y prueba en otro puerto USB. Si sigue igual, reinstala el driver.',
  'Pick the radio model.': 'Elige el modelo de radio.', 'Pick the radio model first': 'Elige primero el modelo de radio', 'Start reading': 'Empezar a leer', 'Start saving': 'Empezar a guardar',
  'Brings in its channels and settings. Your radio does not change, and a copy of what was read is kept.': 'Trae sus canales y ajustes. Tu radio no cambia, y se guarda una copia de lo leído.',
  'Before you start': 'Antes de empezar', 'Experimental driver.': 'Driver experimental.', 'Connecting…': 'Conectando…', 'Reading your radio': 'Leyendo tu radio', 'Saving to the radio': 'Guardando en la radio', 'Do not turn it off': 'No la apagues',
  'Could not read the radio': 'No se pudo leer la radio', 'Could not save to the radio': 'No se pudo guardar en la radio', 'Transfer cancelled': 'Transferencia cancelada', 'Try again': 'Reintentar',
  'Check that the radio is on, the volume is up, the cable is fully inserted and the right model and port are selected.': 'Comprueba que la radio está encendida, con volumen, el cable bien metido y el modelo y puerto correctos.',
  'Read radio / save to radio': 'Leer la radio / guardar en ella', 'Reading memories…': 'Leyendo memorias…', 'Reading banks…': 'Leyendo bancos…',
  'This radio has no memories yet. Read the radio first.': 'Aún no hay memorias. Lee primero la radio.',
  'No session radio. The library shows every frequency.': 'Sin radio de sesión. La biblioteca muestra todas las frecuencias.',
  // files
  'Open file…': 'Abrir archivo…', 'Open a file': 'Abrir un archivo', 'File name': 'Nombre del archivo', 'New empty file': 'Archivo vacío nuevo',
  'Close without saving?': '¿Cerrar sin guardar?', 'Discard changes': 'Descartar cambios', 'Discard changes?': '¿Descartar cambios?',
  'Reloading drops unsaved edits.': 'Recargar descarta los cambios sin guardar.', 'Reload': 'Recargar', 'Saved': 'Guardado', 'Could not save': 'No se pudo guardar',
  'Close this radio': 'Cerrar esta radio', 'Exported': 'Exportado', 'Not saved:': 'Sin guardar:',
  'A live radio keeps every edit as you make it, so there is nothing to save. For a copy on disk, use Export to CSV.': 'Una radio en directo guarda cada cambio al hacerlo, así que no hay nada que guardar. Para una copia en disco, usa Exportar a CSV.',
  'Read your radio or open a file first, then copy these memories into it.': 'Lee tu radio o abre un archivo primero y copia estas memorias ahí.',
  'Copy what you want into a radio; CHIRP converts and checks each memory for it.': 'Copia lo que quieras a una radio; CHIRP convierte y comprueba cada memoria para ella.',
  // settings / banks
  'Search settings': 'Buscar ajustes', 'Setting groups': 'Grupos de ajustes', 'Loading settings…': 'Cargando ajustes…', 'No settings match.': 'Ningún ajuste coincide.',
  'Changed': 'Cambiado', 'General': 'General', 'On': 'Sí', 'Off': 'No', 'Rename bank': 'Renombrar banco', 'Rename': 'Renombrar', 'Double-click to rename': 'Doble clic para renombrar',
  'No bank ·': 'Sin banco ·', 'Each memory can be in one bank. Click the bank cell to choose.': 'Cada memoria puede estar en un banco. Haz clic en la celda del banco para elegirlo.',
  'This radio has fixed banks: you can see them but not change them.': 'Esta radio tiene bancos fijos: puedes verlos pero no cambiarlos.', 'This radio does not allow renaming banks': 'Esta radio no permite renombrar bancos',
  // online sources
  'Choose the search options': 'Elige las opciones de búsqueda', 'Search': 'Buscar', 'Searching': 'Buscando', 'Search failed': 'Falló la búsqueda',
  'No options. Press Search to fetch the list.': 'Sin opciones. Pulsa Buscar para obtener la lista.', 'Search near you, for your radio': 'Buscar cerca de ti, para tu radio',
  'Check your internet connection and the search options. Some sources limit how often you can query them.': 'Revisa tu conexión y las opciones de búsqueda. Algunas fuentes limitan cuántas veces se puede consultar.',
  'Covers': 'Cubre', 'Also show': 'Mostrar también', 'Showing everything, whether or not it fits your radio': 'Se muestra todo, quepa o no en tu radio',
  'Only the bands and modes your': 'Solo las bandas y modos que tu', 'supports are offered. Turn off': 'admite. Desactiva', 'in the top bar to see them all.': 'en la barra superior para verlos todos.',
  // identify
  'What did you store?': '¿Qué guardaste?', 'Where did you hear them?': '¿Dónde las oíste?', 'It could be…': 'Puede ser…', 'Step 1 of 3': 'Paso 1 de 3', 'Step 2 of 3': 'Paso 2 de 3', 'Step 3 of 3': 'Paso 3 de 3',
  'Pick the memories you want to identify. Unnamed ones are selected for you.': 'Elige las memorias que quieres identificar. Las que no tienen nombre ya vienen marcadas.',
  'In another area': 'En otra zona', 'Somewhere else': 'En otro sitio', "I don't know / anywhere": 'No lo sé / en cualquier parte', 'Next': 'Siguiente', 'Apply': 'Aplicar',
  'Best guesses first, with the reasons. Pick one per memory, or leave it as it is. Strong matches are pre-selected.': 'Primero las más probables, con el porqué. Elige una por memoria o déjala como está. Las coincidencias claras vienen marcadas.',
  'Guesses from your library come from your own lists, not from an official register: check them before relying on them.': 'Las propuestas de tu biblioteca salen de tus propias listas, no de un registro oficial: compruébalas antes de fiarte.',
  'Also set repeater offset and tone': 'Poner también desplazamiento y tono del repetidor', 'Leave it as it is': 'Dejarla como está', 'Match score': 'Puntuación',
  'No idea yet: nothing in your library or the channel plans is close to this frequency.': 'Ni idea: nada de tu biblioteca ni de los planes de canales se acerca a esta frecuencia.',
  'Nothing to identify.': 'Nada que identificar.', 'Your list ·': 'Tu lista ·', 'Channel plan': 'Plan de canales', 'Unnamed': 'Sin nombre',
  'Identify frequencies': 'Identificar frecuencias', 'Identify stored frequencies…': 'Identificar frecuencias guardadas…', 'Guess what the stored frequencies are': 'Adivinar qué son las frecuencias guardadas',
  'Open a radio to identify its memories': 'Abre una radio para identificar sus memorias', 'Pick at least one memory': 'Elige al menos una memoria', 'Select some memories first': 'Selecciona primero algunas memorias',
  // palette, shortcuts, misc
  'Search commands, radios, memories…': 'Buscar comandos, radios, memorias…', 'Type to filter…': 'Escribe para filtrar…', 'Nothing matches': 'Nada coincide',
  'Command': 'Comando', 'Navigation': 'Navegación', 'Move between cells': 'Moverse entre celdas', 'Edit the cell': 'Editar la celda', 'Enter or type': 'Intro o escribir',
  'Select rows': 'Seleccionar filas', 'Shift + arrows': 'Mayús + flechas', 'Copy, cut, paste memories': 'Copiar, cortar y pegar memorias', 'Move selected memories': 'Mover las memorias seleccionadas',
  'Undo / redo': 'Deshacer / rehacer', 'Clear selection, close panels': 'Quitar selección, cerrar paneles', 'Arrows': 'Flechas', 'File': 'Archivo', 'View': 'Ver', 'Radio': 'Radio',
  'Show every slot': 'Mostrar todas las posiciones', 'Show memories in use': 'Mostrar memorias en uso', 'Show problems': 'Mostrar problemas',
  'Show only what fits': 'Mostrar solo lo compatible', 'Show everything, not only what fits': 'Mostrar todo, no solo lo compatible', 'Turn off': 'Desactivar', 'Turn on': 'Activar',
  'Dismiss': 'Cerrar', 'More information': 'Más información', 'Open issue page': 'Abrir página de incidencias', 'Save zip…': 'Guardar zip…', 'What happened?': '¿Qué pasó?',
  'What you did, what you expected, what happened instead': 'Qué hiciste, qué esperabas y qué pasó en cambio',
  'Nothing to undo': 'Nada que deshacer', 'Nothing to redo': 'Nada que rehacer', 'Copied': 'Copiado', 'Pasted': 'Pegado', 'Deleted': 'Borrado', 'Moved': 'Movido',
  'Renumbered': 'Renumerado', 'Clustered memories together': 'Memorias agrupadas', 'Copied in portable format. Paste it into any radio.': 'Copiado en formato portable. Pégalo en cualquier radio.',
  'Added': 'Añadido', 'Opened': 'Abierto', 'Updated': 'Actualizado', 'Untitled': 'Sin título', 'Unspecified': 'Sin especificar', 'Scan': 'Escaneo', 'Index': 'Índice',
  'Channel': 'Canal', 'Number': 'Número', 'Show': 'Mostrar', 'Show it': 'Verla', 'Use': 'Usar', 'All': 'Todo', 'Down': 'Abajo', 'detail': 'detalle',
  // online source descriptions and fields
  "Amateur Radio's most comprehensive, worldwide, free repeater directory.": 'El directorio de repetidores de radioaficionado más completo del mundo, gratuito.',
  'Free database of repeaters in Europe. No account is required.': 'Base de datos gratuita de repetidores en Europa. No hace falta cuenta.',
  'Free, up-to-date database of repeaters in Europe. No account is required.': 'Base de datos gratuita y actualizada de repetidores en Europa. No hace falta cuenta.',
  'Repeater networks in Poland and other European countries.': 'Redes de repetidores en Polonia y otros países europeos.',
  'DMR-MARC worldwide DMR repeater list.': 'Lista mundial de repetidores DMR de DMR-MARC.',
  'FM and linear amateur satellites (GitHub mirror).': 'Satélites de radioaficionado FM y lineales (copia en GitHub).',
  'Every satellite transmitter known to SatNOGS.': 'Todos los transmisores de satélite que conoce SatNOGS.',
  'Needs a RadioReference premium account. US ZIP codes only here.': 'Necesita una cuenta premium de RadioReference. Aquí solo códigos postales de EE. UU.',
  'State / province': 'Estado / provincia', 'Service': 'Servicio', 'Distance (km)': 'Distancia (km)', 'Filter': 'Filtro',
  'Only these bands': 'Solo estas bandas', 'Only these modes': 'Solo estos modos', 'Open repeaters only': 'Solo repetidores abiertos',
  'Show dual-mode digital repeaters as FM': 'Mostrar repetidores digitales de modo dual como FM', 'Include results from other areas already downloaded': 'Incluir resultados de otras zonas ya descargados',
  'Working repeaters only': 'Solo repetidores en servicio', 'QTH locator': 'Localizador QTH', 'Network': 'Red', 'City': 'Ciudad', 'State': 'Estado',
  'Username': 'Usuario', 'Password': 'Contraseña', 'US ZIP code': 'Código postal de EE. UU.', 'Radio Amateur Satellites': 'Satélites de radioaficionado',
  'IARU Region 1 (Europe, Africa, Middle East and Northern Asia)': 'IARU Región 1 (Europa, África, Oriente Medio y norte de Asia)',
  'IARU Region 2 (The Americas)': 'IARU Región 2 (América)', 'IARU Region 3 (Asia Pacific)': 'IARU Región 3 (Asia-Pacífico)',
  'Sort this view (slot numbers stay)': 'Ordenar la vista (los números se quedan)', 'Renumber memories (changes slot numbers)': 'Renumerar memorias (cambia los números)',
  'All by frequency': 'Todas por frecuencia', 'All by name': 'Todas por nombre', 'Selected by frequency': 'Seleccionadas por frecuencia', 'Selected by name': 'Seleccionadas por nombre',
  'no name': 'sin nombre',
  'Entries with coordinates are filtered by distance. The coordinates are also used to fill in online searches (RepeaterBook, przemienniki). Entries with no location at all are always shown.': 'Las entradas con coordenadas se filtran por distancia. Las coordenadas también se usan en las búsquedas online (RepeaterBook, przemienniki). Las entradas sin ubicación se muestran siempre.',
  '(coordinates)': '(coordenadas)', '(optional)': '(opcional)',
  'Local stations (airports, repeaters, services) depend on where you were listening, so this narrows the guesses a lot.': 'Las estaciones locales (aeropuertos, repetidores, servicios) dependen de dónde escuchabas, así que esto afina mucho las propuestas.',
  'North American Band Plan': 'Plan de bandas de Norteamérica', 'Australian Amateur Band Plan': 'Plan de bandas de Australia',
  'Show everything, not only what fits my radio': 'Mostrar todo, no solo lo compatible con mi radio', 'Show only what fits my radio': 'Mostrar solo lo compatible con mi radio',
  'Turn off automatic edits': 'Desactivar ajustes automáticos', 'Turn on automatic edits': 'Activar ajustes automáticos',
  'No results. Try a wider search.': 'Sin resultados. Prueba una búsqueda más amplia.',
  'Save to the radio': 'Guardar en la radio', 'Save file': 'Guardar archivo', 'What will change': 'Qué va a cambiar', 'Model:': 'Modelo:', 'In total,': 'En total,',
  'No edits since you opened it: the radio gets the same memories it had.': 'Sin cambios desde que la abriste: la radio recibe las mismas memorias que tenía.',
  'Only the most recent edits are listed.': 'Solo se listan los cambios más recientes.', 'Not saved:': 'No se guardó:',
  'Add frequencies': 'Añadir frecuencias', 'Choose the search options…': 'Elegir opciones de búsqueda…',
  'From your lists, public databases or ready-made lists': 'De tus listas, de bases públicas o de listas de serie',
  'Bring in what the radio holds: download (Alt D)': 'Traer lo que tiene la radio: descargar (Alt D)', 'Replace what the radio holds with this: upload (Alt U)': 'Reemplazar lo que tiene la radio con esto: subir (Alt U)', 'Save the file on this computer (Ctrl S)': 'Guardar el archivo en este ordenador (Ctrl S)',
  'IARU Region 1': 'IARU Región 1', 'IARU Region 2': 'IARU Región 2', 'IARU Region 3': 'IARU Región 3',
  'Language': 'Idioma',
  '. Read your radio to start, or open a saved file.': '. Lee tu radio para empezar, o abre un archivo guardado.',
};

// Texts built from values: [regex, replacement]
const ES_RX = [
  [/^Empty #(\d+)–#(\d+) · (\d+) free$/, 'Vacías #$1–#$2 · $3 libres'],
  [/^New memory in #(\d+)$/, 'Memoria nueva en la #$1'],
  [/^Found \(±(\d+) m\)$/, 'Encontrada (±$1 m)'],
  [/^Found \(±(\d+) m\)\. Check the place and pick your area again\.$/, 'Encontrada (±$1 m). Revisa el lugar y vuelve a elegir tu zona.'],
  [/^Saved (\d+) memories as a list and added it to the library\.$/, 'Guardadas $1 memorias como lista y añadida a la biblioteca.'],
  [/^Updated (\d+) entries$/, 'Actualizadas $1 entradas'],
  [/^What the radio held before was saved at (.*)$/, 'Lo que tenía antes la radio se guardó a las $1'],
  [/^Showing (\d+) matching\.$/, 'Coinciden $1.'],
  [/^A range needs two values, like (.*)$/, 'Un rango necesita dos valores, por ejemplo $1'],
  [/^Put the value in quotes, like (.*)$/, 'Pon el valor entre comillas, por ejemplo $1'],
  [/^Unknown field (.*)$/, 'Campo desconocido: $1'],
  [/^Limit reached: (\d+) characters$/, 'Límite alcanzado: $1 caracteres'],
  [/^ ?Saved as "(.*)": the radio limits the length or the characters of names\.$/, ' Guardado como "$1": la radio limita la longitud o los caracteres de los nombres.'],
  [/^Read from the radio at (.*), not saved to a file yet\.$/, 'Leída de la radio a las $1, sin guardar aún en un archivo.'],
  [/^read at (.*)$/, 'leída a las $1'],
  [/^Written to the radio at (.*)$/, 'Escrita en la radio a las $1'],
  [/^Round to ([\d.]+) MHz$/, 'Redondear a $1 MHz'],
  [/^([\d.]+) kHz step$/, (m, k) => `paso de ${k.replace('.', ',')} kHz`],
  [/^Unable to find a supported tuning step for ([\d.]+)$/, 'Ningún paso de sintonía llega a $1 MHz'],
  [/^(Problem|Warning) in memory (\S+): (.*)$/, (m, k, n, t) => `${k === 'Problem' ? 'Problema' : 'Aviso'} en la memoria ${n}: ${t}`],
  [/^Step (\d) of (\d)$/, 'Paso $1 de $2'],
  [/^(\d+) memories: (.*)$/, '$1 memorias: $2'],
  [/^CHIRP · (\d+) radio models$/, 'CHIRP · $1 modelos de radio'],
  [/^(\d+) memories · (\d+) without a name$/, '$1 memorias · $2 sin nombre'],
  [/^Name (\d+)$/, 'Nombrar $1'],
  [/^(\d+) memories$/, '$1 memorias'],
  [/^Band plan: (.*)$/, (m, b) => 'Plan de bandas: ' + b.replace('Region', 'Región').replace('North American Band Plan', 'Norteamérica').replace('Australian Amateur Band Plan', 'Australia')],
  [/^Fill in repeater offsets, steps and modes from the band plan when you type a frequency\. Change the band plan in the ⋯ menu\.$/, 'Rellena desplazamientos de repetidor, pasos y modos según el plan de bandas al escribir una frecuencia. El plan de bandas se cambia en el menú ⋯.'],
  [/^(.*) · unavailable$/, '$1 · no disponible'],
  [/^Save to the (.*)$/, 'Guardar en la $1'], [/^Read the (.*)$/, 'Leer la $1'],
  [/^This brings in the channels and settings of your (.*)\. The radio does not change\.$/, 'Traeremos los canales y ajustes de tu $1. La radio no cambia.'],
  // Progress messages of the CHIRP drivers
  [/^(?:Cloning|Downloading|Reading) from radio(?:\.\.\.)?$/, 'Leyendo canales y ajustes'], [/^(?:Cloning|Uploading|Writing) to radio(?:\.\.\.)?$/, 'Escribiendo canales y ajustes'],
  // frequency checks and CHIRP validation messages
  [/^ ?(.*) does not tune to ([\d.]+) MHz\. It covers (.*)\.$/, ' La $1 no sintoniza $2 MHz. Cubre $3.'],
  [/^Transmit frequency ([\d.]+) MHz is not supported by this radio$/, 'Esta radio no transmite en $1 MHz'],
  [/^The frequency ([\d.]+) MHz is not supported by this radio$/, 'Esta radio no admite la frecuencia $1 MHz'],
  [/^Frequency (.*) is out of supported ranges (.*)$/, 'La frecuencia $1 está fuera de las bandas que admite: $2'],
  [/^Tx freq (.*) is out of supported range$/, 'La frecuencia de transmisión $1 está fuera de rango'],
  [/^Mode (.*) not supported$/, 'Modo $1 no admitido'], [/^Tone mode (.*) not supported$/, 'Modo de tono $1 no admitido'],
  [/^Cross tone mode (.*) not supported$/, 'Modo cruzado $1 no admitido'], [/^Tone ([\d.]+) not supported$/, 'Tono $1 no admitido'],
  [/^DTCS Polarity (.*) not supported$/, 'Polaridad DTCS $1 no admitida'], [/^DTCS Code (\d+) not supported$/, 'Código DTCS $1 no admitido'],
  [/^Duplex (.*) not supported$/, 'Dúplex $1 no admitido'], [/^Tuning step ([\d.]+) not supported$/, 'Paso de $1 kHz no admitido'],
  [/^Power level (.*) is out of radio's range$/, 'Potencia $1 fuera del rango de la radio'], [/^Power level (.*) not supported$/, 'Potencia $1 no admitida'],
  [/^Name character `(.*)' not supported$/, 'El carácter «$1» no se admite en el nombre'], [/^Location (\d+) is out of range$/, 'La posición $1 está fuera de rango'],
  // upload and download dialogs
  [/^Your cable \((.*) chip\) is plugged in, but its driver is missing\.$/, 'Tu cable (chip $1) está enchufado, pero le falta el driver.'],
  [/^Your cable \((.*) chip\) is plugged in, but Windows cannot use it\.$/, 'Tu cable (chip $1) está enchufado, pero Windows no puede usarlo.'],
  [/^Search (\d+) supported radios, e\.g\. (.*)$/, 'Busca entre $1 radios, p. ej. $2'],
  [/^(WCH|Prolific|FTDI|Silicon Labs) driver$/, 'Driver de $1'], [/^ ?Cable detected on (.*)$/, ' Cable detectado en $1'],
  [/^· Not the radio you are working with \((.*)\)$/, '· No es la radio con la que trabajas ($1)'],
  [/^(\d+) (new memory|new memories): (.*)$/, (m, n, w, r) => `${n} ${n === '1' ? 'memoria nueva' : 'memorias nuevas'}: ${r}`],
  [/^(\d+) (memory changed|memories changed): (.*)$/, (m, n, w, r) => `${n} ${n === '1' ? 'memoria cambiada' : 'memorias cambiadas'}: ${r}`],
  [/^(\d+) (memory emptied|memories emptied): (.*)$/, (m, n, w, r) => `${n} ${n === '1' ? 'memoria vaciada' : 'memorias vaciadas'}: ${r}`],
  [/^ ?(memory changed|memories changed): (.*)$/, (m, w, r) => ` ${w === 'memory changed' ? 'memoria cambiada' : 'memorias cambiadas'}: ${r}`],
  [/^ ?(new memory|new memories): (.*)$/, (m, w, r) => ` ${w === 'new memory' ? 'memoria nueva' : 'memorias nuevas'}: ${r}`],
  [/^ ?(memory emptied|memories emptied): (.*)$/, (m, w, r) => ` ${w === 'memory emptied' ? 'memoria vaciada' : 'memorias vaciadas'}: ${r}`],
  [/^ ?(setting changed|settings changed)$/, (m, w) => w === 'setting changed' ? ' ajuste cambiado' : ' ajustes cambiados'],
  [/^ of (\d+) memories in use$/, ' de $1 memorias en uso'],
  [/^ ?(memory has|memories have) problems: (.*)\. The radio may reject or change them\.$/, (m, w, r) => ` ${w === 'memory has' ? 'memoria tiene' : 'memorias tienen'} problemas: ${r}. La radio puede rechazarlas o cambiarlas.`],
  [/^(\d+) (memory has|memories have) problems: (.*)\. The radio may reject or change them\.$/, (m, n, w, r) => `${n} ${w === 'memory has' ? 'memoria tiene' : 'memorias tienen'} problemas: ${r}. La radio puede rechazarlas o cambiarlas.`],
  [/^(.*)\. Everything the radio holds now is replaced with what you see here\.$/, '$1. Todo lo que tiene ahora la radio se reemplaza por lo que ves aquí.'],
  [/^(\d+) changed · written when you save to the radio$/, '$1 cambiados · se escriben al guardar en la radio'],
  [/^(.*) refused the request \(error 403\)\. The problem is on the server side, not in your settings; try another source or again later\.$/, '$1 rechazó la petición (error 403). El problema está en su servidor, no en tus ajustes; prueba otra fuente o más tarde.'],
  [/^(.*) did not answer within (\d+) seconds\. The site may be down or slow; try again later\.$/, '$1 no respondió en $2 segundos. El sitio puede estar caído o lento; inténtalo más tarde.'],
  [/^Use (IARU Region \d) \((.*)\)$/, (m, r, a) => 'Usar ' + r.replace('Region', 'Región') + ' (' + ({ 'Europe, Africa, Middle East and Northern Asia': 'Europa, África, Oriente Medio y norte de Asia', 'The Americas': 'América', 'Asia Pacific': 'Asia-Pacífico' }[a] || a) + ')'],
  [/^Use North American Band Plan$/, 'Usar el plan de bandas de Norteamérica'], [/^Use Australian Amateur Band Plan$/, 'Usar el plan de bandas de Australia'],
  [/^Your list · (.*)$/, 'Tu lista · $1'],
  [/^1 selected$/, '1 seleccionada'], [/^(\d+) selected$/, '$1 seleccionadas'], [/^Identify (\d+)$/, 'Identificar $1'],
  [/^Near (.*) · within (\d+) km$/, 'Cerca de $1 · en $2 km'],
  [/^Also show (.+)$/, (m, r) => 'Mostrar también ' + r.replace(/ and /g, ' y ')],
  // library notes and location
  [/^Already on the radio in (.*)$/, 'Ya está en la radio en $1'],
  [/^Digital signal: stored as FM for listening$/, 'Señal digital: se guarda como FM para escuchar'],
  [/^Name shortened to (.*)$/, 'Nombre acortado a $1'],
  [/^Stored as (.*)$/, 'Se guarda como $1'],
  [/^(\d+) km away$/, 'a $1 km'],
  [/^(\d+) km away \(your limit is (\d+) km\)$/, 'a $1 km (tu límite es $2 km)'],
  [/^In (.*), outside your area$/, 'En $1, fuera de tu zona'],
  [/^Not a frequency \((.*)\)$/, 'No es una frecuencia ($1)'], [/^No frequency$/, 'Sin frecuencia'],
  [/^Not marked as publishable \((.*)\)$/, 'No marcada como publicable ($1)'], [/^Out of service$/, 'Fuera de servicio'], [/^Not a voice channel \((.*)\)$/, 'No es un canal de voz ($1)'],
  // identify reasons and channel plans
  [/^exact frequency$/, 'frecuencia exacta'],
  [/^([\d.]+) kHz off \(next channel\?\)$/, 'a $1 kHz (¿canal contiguo?)'], [/^([\d.]+) kHz off$/, 'a $1 kHz'],
  [/^(\d+) km from (.*)$/, 'a $1 km de $2'], [/^(\d+) km away, far from (.*)$/, 'a $1 km, lejos de $2'],
  [/^listed for (.*), not your area$/, 'figura en $1, no es tu zona'], [/^national listing \((.*)\)$/, 'listado nacional ($1)'], [/^listed for (.*)$/, 'figura en $1'],
  [/^same mode \((.*)\)$/, 'mismo modo ($1)'], [/^listed as (.*), you store (.*)$/, 'figura como $1, tú guardas $2'],
  [/^(PMR446|LPD433|CB|AIS) channel (\w+)$/, '$1 canal $2'], [/^Marine VHF channel (\d+)$/, 'Canal marino VHF $1'],
  [/^2 m repeater output (\w+) \(input −600 kHz\)$/, 'Salida de repetidor 2 m $1 (entrada −600 kHz)'],
  [/^70 cm repeater output \(input −7\.6 MHz\)$/, 'Salida de repetidor 70 cm (entrada −7,6 MHz)'],
  [/^2 m FM calling frequency \(S20\)$/, 'Frecuencia de llamada FM 2 m (S20)'], [/^70 cm FM calling frequency$/, 'Frecuencia de llamada FM 70 cm'],
  [/^ISS voice downlink$/, 'Bajada de voz de la ISS'], [/^Aviation emergency \(guard\)$/, 'Emergencia aeronáutica (guardia)'],
  [/^Airband \(aviation, AM\): tower, approach or en-route control$/, 'Banda aérea (AM): torre, aproximación o control en ruta'],
  [/^FM broadcast radio station$/, 'Emisora de radio FM'],
  [/^Will set name “(.*)”(.*)$/, (m, n, rest) => `Pondrá el nombre “${n}”${rest.replace(', tone ', ', tono ')}`],
  [/^(.*) · (\d+(?:\.\d+)?) MHz$/, '$1 · $2 MHz'],
  [/^Your own frequency lists, filtered for (.*)\.$/, 'Tus propias listas de frecuencias, filtradas para $1.'],
  [/^Other countries · (\d+)$/, 'Otros países · $1'],
  [/^of (\d+) memories in use$/, 'de $1 memorias en uso'],
  [/^(\d+) ready to add$/, '$1 listas para añadir'],
  [/^ ?ready to add · hidden: (.*)$/, (m, r) => ' listas para añadir · ocultas: ' + r.replace(/(\d+) that do not fit your radio/, '$1 no compatibles con tu radio').replace(/(\d+) outside your area/, '$1 fuera de tu zona')],
  [/^ ?ready to add$/, ' listas para añadir'],
  [/^(\d+) shown · drag onto the table, or select and add$/, '$1 mostradas · arrástralas a la tabla, o selecciona y añade'],
  [/^(\d+) shown$/, '$1 mostradas'],
  [/^(\d+) frequencies(.*)$/, (m, n, rest) => `${n} frecuencias${rest.replace(' · saved ', ' · guardada ')}`],
  [/^: (\d+) of (\d+) fit$/, ': caben $1 de $2'],
  [/^: (\d+) of (\d+) in your area$/, ': $1 de $2 en tu zona'],
  [/^Add (\d+)$/, 'Añadir $1'],
  [/^Add (\d+) to (.*)$/, 'Añadir $1 a $2'],
  [/^Showing the (\d+) of (\d+) that fit (.*)$/, 'Se ven las $1 de $2 compatibles con $3'],
  [/^Showing all (\d+) · (\d+) fit (.*)$/, 'Se ven las $1 · $2 compatibles con $3'],
  [/^(\d+) to fix$/, '$1 por corregir'],
  [/^(\d+) warnings?$/, (m, n) => `${n} aviso${n === '1' ? '' : 's'}`],
  [/^Name (\d+) (memory|memories)$/, (m, n) => `Nombrar ${n} ${n === '1' ? 'memoria' : 'memorias'}`],
  [/^ Added (\d+) (memory|memories)(.*)$/, (m, n, w, rest) => ` Añadidas ${n}${rest.replace(' at #', ' en #').replace(' skipped', ' omitidas')}`],
  [/^ Now working with (.*), the radio in this file$/, ' Ahora trabajas con $1, la radio de este archivo'],
  [/^ Working with (.*)\. The library shows only what fits it\.$/, ' Trabajando con $1. La biblioteca solo muestra lo compatible con ella.'],
  [/^ Read from the (.*)\. A copy was kept\. Save the file when you are done\.$/, ' Leída la $1. Se guardó una copia. Guarda el archivo cuando acabes.'],
  [/^ Saved to the (.*)$/, ' Guardado en la $1'],
  [/^ (\d+) results from (.*)\. Select rows and copy them into a radio\.$/, ' $1 resultados de $2. Selecciona filas y cópialas a una radio.'],
  [/^Search (.*) near me$/, 'Buscar en $1 cerca de mí'],
  [/^Search (.*) with options…$/, 'Buscar en $1 con opciones…'],
  [/^(.*) refused the last search\. The problem is on its side; you can try again\.$/, '$1 rechazó la última búsqueda. El problema es suyo; puedes volver a intentarlo.'],
  [/^(.*) did not answer\. The problem is on its side; you can try again\.$/, '$1 no respondió. El problema es suyo; puedes volver a intentarlo.'],
  [/^Theme: (.*)$/, (m, t) => 'Tema: ' + ({ 'follow system': 'el del sistema', light: 'claro', dark: 'oscuro' }[t] || t)],
  [/^Edit (\d+) memories$/, 'Editar $1 memorias'], [/^Edit (\d+) together…$/, 'Editar $1 a la vez…'], [/^Apply to (\d+)$/, 'Aplicar a $1'],
  [/^Keep \(all: (.*)\)$/, (m, v) => `Mantener (todas: ${v === 'None' ? 'Ninguno' : v})`], [/^Changed (\d+) memories$/, '$1 memorias cambiadas'], [/^Changed 1 memory$/, '1 memoria cambiada'],
  [/^(\d+) not changed:$/, '$1 sin cambiar:'],
  [/^Memories of (.*)$/, 'Memorias de $1'], [/^Results · (.*)$/, 'Resultados · $1'], [/^In the list (.*)$/, 'En la lista $1'],
  [/^(.*): these are the results you already have open\.$/, '$1: son los resultados que ya tienes abiertos.'],
  [/^Useful when you have more than one (.*)\. The name is only shown in CHIRP; leave it empty to use the model\.$/, 'Útil si tienes más de una $1. El nombre solo se ve en CHIRP; déjalo vacío para usar el modelo.'],
  [/^Settings of (.*)$/, 'Ajustes de $1'], [/^Close (.*)$/, 'Cerrar $1'],
  [/^fit your (.*)$/, 'compatibles con tu $1'],
  [/^(\d+) fit your (.*)$/, '$1 compatibles con tu $2'],
  [/^Select (.*)$/, 'Seleccionar $1'],
  [/^Add (.*)$/, 'Añadir $1'],
];

export const lang = () => pref('lang', (navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en');

// Power level names come from the radio driver; show the usual words in Spanish
export function powerLabel(l) {
  if (lang() !== 'es' || typeof l !== 'string') return l;
  return l.replace(/\bHigh\b/i, 'Alta').replace(/\bLow\b/i, 'Baja').replace(/\b(Medium|Mid|Med)\b/i, 'Media');
}

export const tr = text => lang() === 'es' ? toSpanish(text) : text;
// Whatever the interface language is (the command palette searches both)
export function toSpanish(text) {
  if (!text) return text;
  const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0];
  const core = text.trim();
  if (!core) return text;
  if (ES[core] !== undefined) return lead + ES[core] + trail;
  for (const [rx, rep] of ES_RX) {
    if (rx.test(text)) return text.replace(rx, rep);
    if (rx.test(core)) return lead + core.replace(rx, rep) + trail;
  }
  return text;
}

// Radio data and user content keep their text
const SKIP = 'table.db tbody, .lib-item .nm, .mono, textarea, script, style, code, [data-noi18n], .id-t, .prompt-text, #tip';
const ATTRS = ['title', 'placeholder', 'aria-label'];

function doNode(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    const t = tr(n.nodeValue);
    if (t !== n.nodeValue) n.nodeValue = t;
  } else if (n.nodeType === 1) {
    if (n.closest(SKIP)) return;
    for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const t = tr(v); if (t !== v) n.setAttribute(a, t); } }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: x => (x.nodeType === 1 && x.matches(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    let x;
    while ((x = w.nextNode())) {
      if (x.nodeType === 3) { const t = tr(x.nodeValue); if (t !== x.nodeValue) x.nodeValue = t; }
      else for (const a of ATTRS) { const v = x.getAttribute(a); if (v) { const t = tr(v); if (t !== v) x.setAttribute(a, t); } }
    }
  }
}

let obs = null;
export function initI18n() {
  document.documentElement.lang = lang();
  if (lang() !== 'es') { if (obs) { obs.disconnect(); obs = null; } return; }
  doNode(document.body);
  if (obs) return;
  obs = new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach(doNode);
      else if (m.type === 'characterData') doNode(m.target);
      else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); const t = v && !m.target.closest(SKIP) ? tr(v) : v; if (t !== v) m.target.setAttribute(m.attributeName, t); }
    }
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
