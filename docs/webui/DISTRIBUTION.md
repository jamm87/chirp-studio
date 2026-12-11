# CHIRP Studio: cómo distribuirla como .exe y app de macOS

Objetivo: que cualquiera pueda descargar un instalador gratuito y usar la app sin tener Python, para Windows (`.exe`) y macOS (`.dmg`). Linux, de propina.

## Hecho: versión portable de Windows

`powershell -ExecutionPolicy Bypass -File packaging\build.ps1` deja en `dist/` un zip de unos 17 MB y su SHA-256. Se descomprime y se abre, sin instalar nada.

| Archivo | Qué hace |
|---|---|
| `packaging/chirp-studio.spec` | Receta de PyInstaller. Escribe la lista de drivers durante la construcción |
| `packaging/build.ps1` | Crea un entorno limpio, construye, comprueba y comprime |
| `packaging/make_extras.py` | Versión del `.exe`, LEEME, licencias. `check` compara los modelos de radio del paquete con los del código y para si no coinciden |
| `packaging/make_icon.py` | Dibuja `chirp-studio.ico` |

- **Ajustes**: en `%APPDATA%\CHIRP`, o en `Data` junto al `.exe` si existe `portable.txt`.
- **WebView2**: si falta, la app lo dice y ofrece abrir la página de descarga.
- **Cable sin driver**: `chirp/webui/cables.py` lo detecta en Windows y enlaza el driver del fabricante.
- **Falta**: firma, GitHub Actions, macOS (allí `import_drivers()` busca ficheros `.py` y hay que resolverlo) y probar una descarga y una subida reales con el paquete.

Lo que sigue es el plan completo original.

## Resumen

| Pieza | Windows | macOS |
|---|---|---|
| Empaquetado | PyInstaller (`--onedir`) | PyInstaller `.app` (o py2app) |
| Instalador | Inno Setup (`.exe`) o MSIX | `.dmg` con `create-dmg` |
| Motor de la ventana | WebView2 (Edge), ya incluido en Windows 11 | WKWebView del sistema, nada que instalar |
| Firma | Authenticode (Azure Trusted Signing, certificado OV/EV o SignPath gratis para open source) | Developer ID + notarización de Apple |
| Driver del cable | CH340/PL2303/FTDI: Windows Update suele instalarlo | CH340 incluido desde macOS 11; PL2303 necesita driver |
| Compilación | GitHub Actions `windows-latest` | GitHub Actions `macos-14` (arm64) y `macos-13` (Intel) |
| Coste mínimo | 0 € con SignPath (si lo aprueban), o unos 10 USD al mes con Trusted Signing | 99 USD al año (Apple Developer Program) |

**Por qué la firma es imprescindible:** en este mismo PC, App Control de Windows bloquea `chirp-web.exe` porque no está firmado. Le pasará a cualquier usuario con Smart App Control, y el resto verá el aviso de SmartScreen "Windows protegió su PC". En macOS, una app sin notarizar no se abre con doble clic desde macOS 15.

## 1. Preparar el código

1. **Lanzador congelable.** `chirp/webui/__main__.py` ya sirve como punto de entrada. En el build, usar la ventana de pywebview y no `--browser`.
2. **Drivers cargados dinámicamente.** `directory.import_drivers()`, cuando está congelado en Windows, recorre `chirp.drivers.__all__` (no puede listar ficheros). Hay que:
   - generar `__all__` en `chirp/drivers/__init__.py` durante el build (como hace el CHIRP oficial), y
   - pasar a PyInstaller `--collect-submodules chirp.drivers --collect-submodules chirp.sources`.
3. **Ficheros de datos** que hay que incluir: `chirp/webui/static/`, `chirp/stock_configs/`, `chirp/share/`, `chirp/locale/` y la gramática de `lark` (`--collect-data lark`).
4. **Versión.** Fijar `CHIRP_VERSION` / `chirp.__version__` en el build para que el informe de fallo y "Acerca de" la muestren.
5. **Dependencias fijadas** con hashes (`pip-compile --generate-hashes`) para builds reproducibles (ver `SECURITY.md`).
6. **Sin consola.** `pythonw` / `--windowed`, con el registro en `debug.log` de la carpeta de configuración.
7. **Icono** `.ico` (Windows) e `.icns` (macOS) propios del fork.

Comando de partida para PyInstaller (igual en los dos sistemas, cambiando el separador de `--add-data`):

```powershell
pyinstaller --name "CHIRP Studio" --windowed --onedir `
  --icon packaging/chirp-web.ico `
  --collect-submodules chirp.drivers --collect-submodules chirp.sources `
  --collect-data lark `
  --add-data "chirp/webui/static;chirp/webui/static" `
  --add-data "chirp/stock_configs;chirp/stock_configs" `
  --add-data "chirp/share;chirp/share" `
  --add-data "chirp/locale;chirp/locale" `
  chirp/webui/__main__.py
```

Usar `--onedir` y no `--onefile`: arranca más rápido, da menos falsos positivos de antivirus y se firma fichero a fichero.

## 2. Windows

- **WebView2.** Viene con Windows 11 y con la mayoría de Windows 10 actualizados. El instalador debe comprobarlo y, si falta, ejecutar el *Evergreen Bootstrapper* de Microsoft (unos 2 MB) o indicar cómo instalarlo. Sin WebView2, pywebview intenta usar MSHTML (IE), que no sirve.
- **Instalador** con Inno Setup: instala en `Program Files`, crea los accesos del menú Inicio y del escritorio, y añade el desinstalador. MSIX es la alternativa si algún día se publica en Microsoft Store (que firma la app por ti).
- **Firma Authenticode**, en orden de coste:
  1. **SignPath Foundation**: gratis para proyectos open source que cumplan sus requisitos (repo público, build en CI). Se integra con GitHub Actions.
  2. **Azure Trusted Signing**: unos 10 USD al mes. Requiere verificar la identidad (persona o empresa) y está limitado a algunos países; comprobar si cubre España.
  3. **Certificado OV o EV** de una CA (unos 200–600 USD al año). Hoy en día van en token hardware o HSM en la nube.
  Firmar todos los `.exe`/`.dll` propios y el instalador, con sello de tiempo (`/tr`).
- **SmartScreen**: aun firmada, una app nueva gana reputación con descargas. Ayuda firmar siempre con la misma identidad.
- **Cable USB**: casi todos los Baofeng y Quansheng usan CH340 o PL2303. Windows Update instala CH340 solo. Los PL2303 falsificados fallan con los drivers modernos: enlazar la página del CHIRP oficial sobre cables.

## 3. macOS

- **Arquitecturas**: un build `arm64` (Apple Silicon) y otro `x86_64` (Intel), o un `universal2` si el Python usado es universal.
- **Ventana**: pywebview usa WKWebView a través de `pyobjc` (`pyobjc-framework-WebKit`), que hay que incluir.
- **Firma y notarización**:
  1. Apple Developer Program (99 USD al año) → certificado "Developer ID Application".
  2. `codesign --deep --options runtime --timestamp` con *hardened runtime*. Python suele necesitar el *entitlement* `com.apple.security.cs.disable-library-validation`.
  3. `xcrun notarytool submit … --wait` y luego `xcrun stapler staple` sobre la `.app` y el `.dmg`.
- **Puerto serie**: no hace falta *entitlement* fuera de la App Store. CH340 funciona sin driver desde macOS 11; PL2303 y algunos FTDI necesitan el del fabricante.
- **DMG** con `create-dmg` (fondo con flecha hacia Aplicaciones).

## 4. Linux (opcional)

Flatpak (el CHIRP oficial ya tiene receta en `flathub/`) o AppImage. pywebview necesita GTK + WebKit2GTK o Qt WebEngine. El usuario debe estar en el grupo `dialout` (o `uucp`) para usar el puerto serie.

## 5. Automatizar con GitHub Actions

Un flujo `release.yml` que se lanza al crear una etiqueta `v*`:

```yaml
jobs:
  build:
    strategy:
      matrix:
        os: [windows-latest, macos-14, macos-13]
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.12' }
      - run: pip install -r requirements-lock.txt pyinstaller
      - run: python -m pytest tests/unit/test_webui_*.py -q
      - run: pyinstaller packaging/chirp-web.spec
      # Windows: firmar (SignPath/Trusted Signing) e Inno Setup
      # macOS: codesign + notarytool + create-dmg
      - uses: actions/upload-artifact@v4
  release:
    needs: build
    # adjunta .exe, .dmg y SHA256SUMS a una GitHub Release
```

Los minutos de Actions son gratis en repos públicos. Los secretos de firma (certificado de Apple, credenciales de Azure o SignPath) se guardan como *secrets* del repositorio.

## 6. Licencia y nombre del fork

- CHIRP es **GPLv3**. El fork también: hay que publicar el código fuente de cada versión (la Release de GitHub lo cumple), mantener `COPYING` y los avisos de copyright, y marcar los cambios.
- **Nombre**: no presentarlo como el CHIRP oficial. Algo como "CHIRP Web (fork no oficial)" o un nombre propio, con un icono distinto del logo de CHIRP, y un enlace al proyecto original. Conviene escribir a los mantenedores (lista *developers* de chirpmyradio.com): puede que les interese integrar la interfaz web en el proyecto, lo que ahorraría mantener la firma y los builds por separado.
- Las dependencias incluidas (pywebview BSD, requests Apache-2.0, pyserial BSD, lark MIT) son compatibles con GPLv3. Incluir sus licencias en el instalador (PyInstaller no lo hace solo).

## 7. Lista de comprobación antes de publicar

- [ ] `__all__` de drivers generado y todos los modelos cargan en el build congelado
- [ ] La ventana abre sin consola; `debug.log` se escribe en la carpeta de configuración
- [ ] Descargar y subir con un cable real (CH340 y PL2303) en Windows 10, Windows 11 y macOS arm64/Intel
- [ ] Instalador firmado; SmartScreen y Gatekeeper no bloquean
- [ ] `CHIRP_WEBUI_DEBUG` desactivado y `--no-token` no accesible
- [ ] Sumas SHA-256 publicadas junto a los instaladores
- [ ] README del fork con capturas, la imagen `social-preview.png` y el enlace al CHIRP original

## Estimación

| Tarea | Esfuerzo |
|---|---|
| Spec de PyInstaller, datos y drivers | 1–2 días |
| Instalador Windows + WebView2 | 1 día |
| Firma y notarización macOS | 1 día, más la espera de la cuenta de Apple |
| CI con GitHub Actions y Releases | 1–2 días |
| Pruebas con radios y cables reales | 1–2 días |

Coste anual: 99 USD (Apple), más 0 € (SignPath) o unos 120 USD (Trusted Signing) para Windows. Los precios son orientativos: compruébalos antes de contratar.
