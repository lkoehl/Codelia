// Die deutschen Texte der Blockly-Blöcke: erst Blocklys Übersetzung, dann unsere Anpassungen.
// Eigene Datei, damit die Oberfläche und die Prüfungen ohne Oberfläche dieselben Texte sehen.

import * as Blockly from "blockly";
import * as deMessages from "blockly/msg/de";

export function setzeDeutscheMeldungen(): void {
  Blockly.setLocale(deMessages as unknown as { [key: string]: string });
  const msg = Blockly.Msg;
  // Eigene Funktionen sollen sich wie in der Schule lesen: „Funktion [tu etwas]“.
  msg["PROCEDURES_DEFNORETURN_TITLE"] = "Funktion";
  msg["PROCEDURES_DEFNORETURN_PROCEDURE"] = "tu etwas";
  // Blocklys Übersetzung lässt die Warnung einer abgeschalteten Funktion auf Englisch.
  msg["PROCEDURES_CALL_DISABLED_DEF_WARNING"] = "Die Funktion „%1“ kann nicht laufen, weil ihre Definition abgeschaltet ist.";
  // „wenn … dann … sonst“ statt „falls … mache … sonst falls“: So heißt es im Unterricht
  // und in den Aufgabenkarten der Lernreihe.
  msg["CONTROLS_IF_MSG_IF"] = "wenn";
  msg["CONTROLS_IF_MSG_THEN"] = "dann";
  msg["CONTROLS_IF_MSG_ELSEIF"] = "sonst wenn";
  msg["CONTROLS_IF_IF_TITLE_IF"] = "wenn";
  msg["CONTROLS_IF_ELSEIF_TITLE_ELSEIF"] = "sonst wenn";
}
