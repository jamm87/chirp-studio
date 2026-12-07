# Tus listas de frecuencias en CHIRP Studio

La **biblioteca** de CHIRP Studio reúne las frecuencias que puedes querer meter en tus radios. Te enseña solo las que tu radio puede usar y, si indicas dónde estás, las de tu zona. Las añades a la radio arrastrándolas o con un clic.

## Lo que trae de serie

Las listas abiertas del proyecto [Radio España (radio-repo)](https://github.com/jamm87/radio-repo), con licencia MIT:

- [`frecuencias.json`](https://raw.githubusercontent.com/jamm87/radio-repo/main/data/frecuencias.json): frecuencias de escucha y de uso libre en España (aeronáutica, marítima, PMR446, radioaficionados…).
- [`repetidores_balizas_ure.json`](https://raw.githubusercontent.com/jamm87/radio-repo/main/data/repetidores_balizas_ure.json): repetidores y balizas de radioaficionado de la URE, con canal, subtono y posición.

Puedes quitarlas o volver a añadirlas desde **Ajustes de la biblioteca**.

## Tu propia lista

Una lista es una hoja de cálculo con una fila por frecuencia. Sirve un CSV o un Excel guardado en tu ordenador, o un enlace a uno en la web (por ejemplo, en GitHub).

1. **Descarga la plantilla**. En la app: Biblioteca → *Haz tu lista con la plantilla*. También está aquí: [`plantilla-frecuencias.xlsx`](plantilla-frecuencias.xlsx), [`plantilla-frecuencias.csv`](plantilla-frecuencias.csv) (en inglés: [`frequency-template.xlsx`](frequency-template.xlsx), [`frequency-template.csv`](frequency-template.csv)).
2. **Rellénala** en Excel, LibreOffice o Google Sheets, o pide ayuda a un asistente de IA (ver más abajo).
3. **Añádela**: Ajustes de la biblioteca → *Añadir un archivo de este ordenador…*. Si sigues editando el archivo, se vuelve a leer cada vez que actualizas la biblioteca.

También puedes guardar lo que ya tiene una radio como lista: abre la radio y, en el menú ⋯, elige **Guardar como mi lista…**. Si tienes filas seleccionadas, guarda solo esas.

### Columnas

CHIRP Studio reconoce las columnas por su nombre, en español o en inglés, y no importa el orden. Solo hace falta la frecuencia.

| Columna | Qué poner |
|---|---|
| Frecuencia | En MHz, con punto: `145.500`. Obligatoria. También vale `145500 kHz`. |
| Nombre | Lo que muestra la radio. Casi todas guardan de 6 a 12 caracteres. |
| Modo | `FM`, `NFM`, `AM`, `USB`… Si está vacío, FM. |
| Duplex | Solo en repetidores: `+` o `-` (o `split`). |
| Desplazamiento | Separación del repetidor en MHz: `0.6` en 2 m, `7.6` en 70 cm. |
| Tono | Subtono CTCSS en Hz, por ejemplo `88.5`. Vacío si no tiene. |
| Comentario | Lo que te ayude a recordarla. |
| Categoría | Agrupa en la biblioteca: Radioaficionados, Aeronáutica, PMR446… |
| Zona | Población o zona; la usa el filtro de ubicación. |
| Latitud, Longitud | Opcional: grados decimales, para filtrar por distancia. |
| Enlace | Opcional: una página web. |

Otros nombres que también reconoce: *Freq*, *Canal*, *Indicativo*, *Shift*, *CTCSS*, *Subtono*, *Notas*, *Banda*, *Tipo*, *Ciudad*, *Provincia*, *Locator* (cuadrícula Maidenhead) y las columnas del CSV que exporta CHIRP.

## Con ayuda de un asistente de IA

Un asistente como ChatGPT, Claude o Gemini puede preparar o arreglar la lista por ti. Copia una de estas peticiones (también están en la app, con botón de copiar), cambia lo que va entre corchetes y pega el resultado en la plantilla o guárdalo como `.csv`.

> **Revisa lo que te devuelva** antes de pasarlo a la radio: un asistente puede equivocarse o inventar datos. Y escucha antes de transmitir.

**Lo que se oye desde mi ciudad**

```
Usa estas listas abiertas de frecuencias de España:
https://raw.githubusercontent.com/jamm87/radio-repo/main/data/frecuencias.json y
https://raw.githubusercontent.com/jamm87/radio-repo/main/data/repetidores_balizas_ure.json.
Elige las que probablemente se puedan escuchar desde [TU CIUDAD] con un walkie de mano:
repetidores cercanos, aeropuertos y servicios de la zona y canales de uso libre.
Devuélvelo como CSV separado por comas con estas columnas, en este orden:
Frecuencia,Nombre,Modo,Duplex,Desplazamiento,Tono,Comentario,Categoría,Zona,Latitud,Longitud,Enlace.
Frecuencia en MHz con punto decimal; Nombre de 12 caracteres como máximo; Modo FM, NFM o AM;
Duplex + o - y Desplazamiento en MHz solo en repetidores; Tono = subtono CTCSS en Hz.
No inventes datos: si no sabes algo, deja la celda vacía.
```

**Arreglar un CSV que no encaja**

```
Este CSV de frecuencias no tiene el formato que necesito. Devuélvelo como CSV separado por
comas con estas columnas, en este orden:
Frecuencia,Nombre,Modo,Duplex,Desplazamiento,Tono,Comentario,Categoría,Zona,Latitud,Longitud,Enlace.
Convierte las frecuencias a MHz si vienen en kHz o Hz. No cambies ninguna frecuencia;
si una fila es dudosa, dilo en Comentario.

[PEGA AQUÍ TU CSV]
```

**Pasar una lista de una web o un PDF**

```
Convierte esta lista de frecuencias (copiada de una web, un PDF o un documento) en una tabla
CSV con las columnas Frecuencia,Nombre,Modo,Duplex,Desplazamiento,Tono,Comentario,Categoría,
Zona,Latitud,Longitud,Enlace. No inventes datos: deja vacío lo que no sepas.

[PEGA AQUÍ EL TEXTO]
```

**Revisar mi lista para mi radio**

```
Revisa esta lista para una radio [MARCA Y MODELO]. Dime qué frecuencias quedan fuera de sus
bandas, qué nombres pasan de [N] caracteres, qué filas están repetidas y qué repetidores no
tienen subtono o desplazamiento. No cambies nada sin decirlo.

[PEGA AQUÍ TU CSV]
```

Más ideas: *«Añade a cada repetidor de esta lista su subtono y su desplazamiento según la lista de la URE»*, *«Ordena esta lista por categorías y acorta los nombres a 8 caracteres sin que se repitan»*, *«Hazme una lista con los canales PMR446 y los 8 primeros canales marinos»*.

## Escuchar es libre; difundir lo que oyes, no

En España se puede recibir cualquier frecuencia, pero **no** divulgar ni aprovechar el contenido de comunicaciones que no van dirigidas al público. Para transmitir hace falta licencia, salvo en las bandas de uso libre (PMR446, CB).
