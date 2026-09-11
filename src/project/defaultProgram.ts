// Beispielprogramm für den ersten Start: erst ein Gruß, dann das blinkende
// Herz in der Endlosschleife — alles hängt am Startblock, wie es die Regel
// „nur Angedocktes wird ausgeführt“ verlangt.

export const defaultProgram = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: "codelia_on_start",
        id: "start0",
        x: 40,
        y: 40,
        next: {
          block: {
            type: "codelia_display_text",
            id: "hallo1",
            inputs: { TEXT: { shadow: { type: "text", fields: { TEXT: "Hallo!" } } } },
            next: {
              block: {
                type: "codelia_forever",
                id: "start1",
                inputs: {
                  DO: {
                    block: {
                      type: "codelia_display_image",
                      id: "herz1",
                      fields: { IMAGE: "HEART" },
                      next: {
                        block: {
                          type: "codelia_wait",
                          id: "warte1",
                          inputs: {
                            TIME: {
                              shadow: { type: "math_number", fields: { NUM: 500 } },
                            },
                          },
                          next: {
                            block: {
                              type: "codelia_display_clear",
                              id: "aus1",
                              next: {
                                block: {
                                  type: "codelia_wait",
                                  id: "warte2",
                                  inputs: {
                                    TIME: {
                                      shadow: { type: "math_number", fields: { NUM: 500 } },
                                    },
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
};
