// Projektformat — ab dem ersten Commit versioniert (Regel 1 in docs/PLAN.md).
// Ohne formatVersion würde die erste Blockumbenennung alle gespeicherten
// Projekte zerstören; Migrationen kommen hier hin.

// Version 2: „Beim Start" ist ein Hut-Block — Blöcke hängen per next-Kerbe
// dran statt in einem Rahmen-Input. Gespeicherte Projekte aus Version 1
// verwenden das alte Format und werden bewusst verworfen, solange der Editor
// noch vor der ersten Veröffentlichung steht.
export const FORMAT_VERSION = 2;

export interface ProjectState {
  formatVersion: number;
  name: string;
  /** Blockly-Workspace als JSON (Blockly.serialization.workspace.toJson). */
  workspace: object;
  savedAt: string;
}

const STORAGE_KEY = "codelia.project.current";

export function saveProject(name: string, workspace: object): void {
  const state: ProjectState = {
    formatVersion: FORMAT_VERSION,
    name,
    workspace,
    savedAt: new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function loadProject(): ProjectState | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const state = JSON.parse(raw) as ProjectState;
    if (state.formatVersion !== FORMAT_VERSION) return null;
    if (!state.workspace || typeof state.name !== "string") return null;
    return state;
  } catch {
    return null;
  }
}
