# Bestandteile anderer Projekte

Codelia selbst steht unter der [EUPL-1.2](LICENSE). Mit ausgeliefert werden
Bestandteile anderer Projekte, jeweils unter ihrer eigenen freien Lizenz:

| Bestandteil | Wo | Lizenz |
| --- | --- | --- |
| MicroPython-Firmware für den Calliope mini 3 | `firmware/calliope-v3.hex` | MIT (Texte unten) |
| Blockly, @blockly/field-colour | Paket; Bilder in `public/blockly-media/` | Apache-2.0, © Google LLC |
| React, React DOM | Paket | MIT, © Facebook, Inc. and its affiliates |
| DAP.js | Paket | MIT, © Arm Limited |
| @microbit/microbit-fs | Paket | MIT, © Micro:bit Educational Foundation and contributors |
| events | Paket | MIT, © Joyent, Inc. and other Node contributors |
| Schriften Atkinson Hyperlegible, Baloo 2, JetBrains Mono (über Fontsource) | Paket | SIL Open Font License 1.1 |

Beim Bauen kommen weitere Werkzeuge dazu (Vite, TypeScript, vite-plugin-pwa
mit Workbox); sie stehen unter MIT oder Apache-2.0 und landen nur zum Teil
(Service Worker von Workbox, MIT, © Google LLC) in der fertigen Seite. Die vollständigen
Lizenztexte der Pakete liegen nach `npm install` in `node_modules/<paket>/`.

Den Text der Apache-2.0 gibt es unter <https://www.apache.org/licenses/LICENSE-2.0>,
den der SIL OFL 1.1 unter <https://openfontlicense.org/>.

## MicroPython-Firmware für den Calliope mini 3

Herkunft und Version stehen in [firmware/README.md](firmware/README.md). Die
Firmware wird unverändert übernommen.

### calliope-edu/micropython-calliope-mini-v3

```
The MIT License (MIT)

Copyright (c) 2020 Damien P. George

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### calliope-edu/calliope-mini-python-editor (Quelle der fertigen .hex-Datei)

```
Copyright (c) 2021 - 2022 Micro:bit Educational Foundation

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```
