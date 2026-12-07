# CHIRP Web UI: análisis de seguridad

Revisión de `chirp/webui` (rama `webui`), noviembre 2026. Alcance: el servidor local, la API RPC, el frontend, los datos que se descargan de internet, el almacenamiento de credenciales y la distribución.

## Resumen

| Área | Estado | Riesgo residual |
|---|---|---|
| Exposición de red | Solo `127.0.0.1`, puerto aleatorio | Bajo |
| Acceso a la API desde otras webs (CSRF, DNS rebinding) | Token por arranque, comprobación de `Host` y `Origin`, `Content-Type: application/json` obligatorio | Bajo |
| Inyección en la interfaz (XSS) con datos de internet | Escapado sistemático, CSP estricta, enlaces solo `http(s)` | Bajo |
| Credenciales | La app ya no guarda ninguna: la biblioteca solo lee archivos y enlaces públicos | — |
| Acceso a ficheros | La API puede leer y escribir cualquier ruta del usuario | Bajo (requiere el token) |
| Informe de fallo | Filtra líneas con `password`/`token`; incluye la imagen de la radio | Bajo |
| Cadena de suministro y distribución | Dependencias sin fijar; ejecutables sin firmar | **Medio** |

No se han encontrado vulnerabilidades críticas. Los dos puntos medios son la forma de guardar el token y la falta de firma de código y de versiones fijadas para la distribución pública.

## Modelo de amenazas

La app es de un solo usuario y funciona en su ordenador. Los atacantes realistas son:

1. **Una página web maliciosa** abierta en el navegador del usuario mientras CHIRP está en marcha. Intentaría llamar a `http://127.0.0.1:<puerto>/rpc` para leer ficheros o escribir en la radio.
2. **Datos hostiles de internet**: entradas de la biblioteca (archivos, enlaces de GitHub) o resultados de fuentes online (RepeaterBook, przemienniki…) con HTML o URLs `javascript:` preparadas para ejecutarse en la interfaz.
3. **Otro usuario o malware en el mismo equipo.** Fuera de alcance: con acceso local puede leer la configuración de CHIRP y el puerto serie de todos modos.
4. **Un instalador manipulado** distribuido como si fuera el oficial.

## Controles implementados

### Servidor (`server.py`)

- **Solo escucha en `127.0.0.1`**, con un puerto que elige el sistema. No es accesible desde la red local.
- **Token por arranque** (`secrets.token_urlsafe(24)`, 192 bits). Viaja en la cabecera `X-Chirp-Token`, o en `?t=` solo para `/events`, porque `EventSource` no permite cabeceras. Se compara en tiempo constante con `secrets.compare_digest`.
- **Cabecera `Host`**: solo `127.0.0.1` o `localhost`. Esto bloquea el *DNS rebinding*.
- **Cabecera `Origin`**: si el navegador la envía, debe ser el propio servidor; `null` se rechaza. Así una web ajena no puede llamar a la API ni aunque se arranque con `--no-token`.
- **`Content-Type: application/json` obligatorio** en `/rpc` (si no, 415). Ese tipo obliga al navegador a hacer una consulta CORS previa, que el servidor nunca aprueba, de modo que los formularios y `fetch` "simples" de otras webs no llegan.
- **Límite de 8 MB** por petición (413).
- **Ficheros estáticos**: la ruta se normaliza y se comprueba que queda dentro de `static/`, lo que evita el *path traversal*.
- **Cabeceras de seguridad**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, y en el HTML esta CSP:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'self' about:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.
- **Errores**: las excepciones se registran en el log y se devuelve el mensaje, nunca la traza completa.

Tests: `tests/unit/test_webui_server.py` cubre el token, `Origin`, `Content-Type` y las cabeceras.

### Frontend (`static/js`)

- Todo el texto que llega del servidor o de internet pasa por `esc()` antes de entrar en `innerHTML`.
- Los enlaces de la biblioteca solo se muestran si empiezan por `http://` o `https://` (`safeUrl`), así que se descartan `javascript:` y `data:`.
- `script-src 'self'` impide ejecutar scripts inyectados aunque fallara un escapado.
- La vista de impresión se pinta en un `iframe` con `srcdoc`, que hereda la CSP.
- El token llega en el fragmento `#t=…` de la URL. El fragmento no se envía al servidor ni aparece en `Referer`.

### Datos de internet

- **Biblioteca**: solo URLs `http(s)` que configura el propio usuario. Los enlaces de GitHub se convierten a `raw.githubusercontent.com`. Hay un tiempo máximo de 30 s y la respuesta se interpreta como JSON, nunca se ejecuta.
- **Fuentes online**: se usan los módulos de CHIRP (`chirp/sources`) dentro de un hilo con un límite de 60 s.
- Los datos se convierten en `Memory` de CHIRP y se validan con `validate_memory` antes de escribir en la radio.

### Credenciales

- La integración con Notion se quitó: la app ya no guarda tokens ni contraseñas.
- La API nunca devuelve el token, solo si existe (`needs_token`).
- El informe de fallo quita las líneas de la configuración que contienen `password` o `token`.

## Riesgos pendientes y recomendaciones

| # | Riesgo | Recomendación | Prioridad |
|---|---|---|---|
| 2 | Dependencias sin versión fija (`requests`, `pyserial`, `lark`, `pywebview`, `yattag`…) | Ficheros de bloqueo con hashes (`pip-compile --generate-hashes`) para los builds; Dependabot o `pip-audit` en CI | Alta |
| 3 | Ejecutables sin firma | Firma Authenticode en Windows y Developer ID + notarización en macOS (ver `DISTRIBUTION.md`); publicar sumas SHA-256 | Alta |
| 4 | `--no-token` desactiva una capa | Mantenerlo solo para desarrollo; `Origin` y `Content-Type` siguen protegiendo. Valorar que solo funcione con `CHIRP_WEBUI_DEBUG` | Media |
| 5 | La API puede abrir y guardar cualquier ruta | Es lo esperado en una app de escritorio. Si algún día se expone fuera de `127.0.0.1`, restringir a carpetas elegidas en diálogos | Baja |
| 6 | Token en `?t=` para SSE | Puede quedar en el historial del navegador en modo `--browser`. Alternativa: cookie `HttpOnly; SameSite=Strict` emitida al cargar la página | Baja |
| 7 | El informe incluye la imagen de la radio (canales, a veces indicativo o nombre) | Avisar en el diálogo antes de crear el zip y permitir excluirla | Baja |
| 8 | `style-src 'unsafe-inline'` | Necesario para estilos calculados (posiciones de filas virtualizadas). Riesgo bajo con `script-src 'self'` | Baja |
| 9 | `webview.start(debug=…)` con `CHIRP_WEBUI_DEBUG` | Asegurar que los builds de distribución no lo activen | Baja |
| 10 | Ventana de pywebview y enlaces externos | Las páginas externas deben abrirse en el navegador del sistema, no dentro de la ventana de la app | Baja |

## Cómo verificar

```powershell
.venv\Scripts\python -m pytest tests/unit/test_webui_server.py -q
.venv\Scripts\python -m pip install pip-audit; .venv\Scripts\pip-audit
```

Prueba manual de CSRF: con la app abierta, desde la consola de cualquier otra web, ejecutar `fetch('http://127.0.0.1:<puerto>/rpc',{method:'POST',body:'{}'})`. Debe fallar con 403 o 415.
