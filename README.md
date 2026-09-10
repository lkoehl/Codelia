# Codelia

Blockly-Editor für den Calliope mini 3, als Website. Blöcke werden zu Python übersetzt
und im Browser in eine fertige `.hex` eingebettet — ohne Server.

- **Umsetzungsplan:** [docs/PLAN.md](docs/PLAN.md)
- **Hardware- und API-Referenz:** [docs/hardware-mini3.md](docs/hardware-mini3.md)
- **Durchstich zum Ausprobieren:** [spike/](spike/)

```bash
cd spike && npm install && node build-hex.mjs
```

Erzeugt `spike/programm.hex`. Diese Datei auf das USB-Laufwerk `MINI` kopieren —
auf dem Board sollte ein Herz blinken.
