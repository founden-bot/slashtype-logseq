import "@logseq/libs";
import {
  DEFAULT_API_BASE,
  DEFAULT_SNIPPETS,
  Snippet,
  expandBlockKeyword,
  expandSnippetText,
  fetchCloudSnippets,
  normalizeKeyword,
  normalizeLineEndings,
  normalizeSnippets,
  pushCloudSnippet,
} from "./core";

interface LogseqLike {
  ready(fn: () => Promise<void> | void): { catch: (cb: (err: unknown) => void) => void };
  settings?: Record<string, unknown>;
  useSettingsSchema(schema: unknown[]): void;
  updateSettings(patch: Record<string, unknown>): void;
  onSettingsChanged(cb: (next: Record<string, unknown>, prev: Record<string, unknown>) => void): void;
  UI: {
    showMsg(msg: string, status?: string): void;
  };
  Editor: {
    registerSlashCommand(tag: string, action: () => Promise<void> | void): void;
    getCurrentBlock(): Promise<{ uuid: string; content: string } | null>;
    getCurrentPage(): Promise<{ name?: string; originalName?: string } | null>;
    insertAtEditingCursor(content: string): Promise<void>;
    updateBlock(uuid: string, content: string): Promise<void>;
  };
  App: {
    registerCommandPalette(opts: { key: string; label: string }, action: () => Promise<void> | void): void;
  };
}

declare const logseq: LogseqLike;

let activeSnippets: Snippet[] = [...DEFAULT_SNIPPETS];
const registeredSlash = new Set<string>();

function getApiBase(): string {
  const raw = typeof logseq.settings?.apiBase === "string" ? logseq.settings.apiBase : DEFAULT_API_BASE;
  return (raw || DEFAULT_API_BASE).replace(/\/+$/, "");
}

function getApiKey(): string {
  return typeof logseq.settings?.apiKey === "string" ? logseq.settings.apiKey.trim() : "";
}

function loadLocalSnippets(): Snippet[] {
  const raw = logseq.settings?.localSnippetsJson;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      const norm = normalizeSnippets(parsed);
      if (norm.length > 0) return norm;
    } catch {
      // Keep defaults if user JSON is incomplete while editing.
    }
  }
  return [...DEFAULT_SNIPPETS];
}

async function readClipboardIfNeeded(body: string): Promise<string> {
  if (!body.includes("{clipboard}")) return "";
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    // Ignore clipboard unavailability.
  }
  return "";
}

async function currentPageName(): Promise<string> {
  try {
    const page = await logseq.Editor.getCurrentPage();
    return page?.originalName || page?.name || "";
  } catch {
    return "";
  }
}

function registerSnippetSlashCommands(snippets: Snippet[]): void {
  for (const s of snippets) {
    const label = `Slashtype ${s.keyword}${s.name && s.name !== s.keyword ? ` — ${s.name}` : ""}`;
    if (registeredSlash.has(label)) continue;
    registeredSlash.add(label);
    logseq.Editor.registerSlashCommand(label, async () => {
      const clipboard = await readClipboardIfNeeded(s.text);
      const page = await currentPageName();
      const text = expandSnippetText(s.text, { clipboard, page });
      await logseq.Editor.insertAtEditingCursor(text);
    });
  }
}

async function expandCurrentBlock(): Promise<void> {
  const block = await logseq.Editor.getCurrentBlock();
  if (!block || !block.content) {
    logseq.UI.showMsg("Slashtype: place your cursor in a block with a /keyword.", "warning");
    return;
  }
  const page = await currentPageName();
  const prelim = expandBlockKeyword(block.content, activeSnippets, { page });
  if (!prelim) {
    logseq.UI.showMsg("Slashtype: no matching /keyword at the end of this block.", "warning");
    return;
  }
  const clipboard = await readClipboardIfNeeded(prelim.snippet.text);
  const finalResult = expandBlockKeyword(block.content, activeSnippets, { page, clipboard });
  if (!finalResult) return;
  await logseq.Editor.updateBlock(block.uuid, finalResult.expanded);
}

async function saveCurrentBlockAsSnippet(): Promise<void> {
  const block = await logseq.Editor.getCurrentBlock();
  if (!block || !block.content.trim()) {
    logseq.UI.showMsg("Slashtype: current block is empty.", "warning");
    return;
  }
  const lines = normalizeLineEndings(block.content).split("\n");
  const firstToken = lines[0].trim().split(/\s+/)[0];
  const kw = normalizeKeyword(firstToken);
  if (!kw) {
    logseq.UI.showMsg("Slashtype: start the block with a /keyword followed by snippet text (e.g. /sig Best, Alex).", "warning");
    return;
  }
  const rest = block.content.slice(block.content.indexOf(firstToken) + firstToken.length).trim();
  if (!rest) {
    logseq.UI.showMsg(`Slashtype: add snippet text after ${kw}.`, "warning");
    return;
  }
  const item: Snippet = { keyword: kw, name: kw, text: rest };
  const key = getApiKey();
  if (key) {
    const res = await pushCloudSnippet(getApiBase(), key, item);
    if (!res.ok) {
      logseq.UI.showMsg(`Slashtype: ${res.error}`, "error");
      return;
    }
  }
  const next = activeSnippets.filter((s) => s.keyword.toLowerCase() !== kw.toLowerCase());
  next.push(item);
  activeSnippets = next;
  if (!key) {
    logseq.updateSettings({ localSnippetsJson: JSON.stringify(activeSnippets, null, 2) });
  }
  registerSnippetSlashCommands([item]);
  logseq.UI.showMsg(`Slashtype: saved ${kw}${key ? " to your cloud library" : " locally"}.`, "success");
}

async function syncNow(notify: boolean): Promise<void> {
  const key = getApiKey();
  if (!key) {
    activeSnippets = loadLocalSnippets();
    registerSnippetSlashCommands(activeSnippets);
    if (notify) {
      logseq.UI.showMsg("Slashtype: using offline local snippets. Add an app key in settings to sync.", "info");
    }
    return;
  }
  const res = await fetchCloudSnippets(getApiBase(), key);
  if (!res.ok) {
    if (notify) logseq.UI.showMsg(`Slashtype: ${res.error}`, "error");
    return;
  }
  activeSnippets = res.snippets;
  registerSnippetSlashCommands(activeSnippets);
  if (notify) {
    logseq.UI.showMsg(`Slashtype: synced ${res.snippets.length} snippet${res.snippets.length === 1 ? "" : "s"}.`, "success");
  }
}

export async function main(): Promise<void> {
  logseq.useSettingsSchema([
    {
      key: "apiKey",
      type: "string",
      default: "",
      title: "Slashtype app key (optional)",
      description:
        "Create a scoped read-and-add key at https://slashtype.co/app/keys?app=logseq to sync one snippet library across Logseq, Mac, Windows, browsers, and editors. Leave blank to stay 100% offline.",
    },
    {
      key: "apiBase",
      type: "string",
      default: DEFAULT_API_BASE,
      title: "Slashtype API base URL",
      description: "Defaults to https://slashtype.co.",
    },
    {
      key: "localSnippetsJson",
      type: "string",
      inputAs: "textarea",
      default: JSON.stringify(DEFAULT_SNIPPETS, null, 2),
      title: "Offline local snippets (JSON)",
      description: "Used when no Slashtype app key is configured (20 free local snippets).",
    },
  ]);

  activeSnippets = loadLocalSnippets();
  registerSnippetSlashCommands(activeSnippets);

  logseq.Editor.registerSlashCommand("Slashtype: Expand /keyword in block", expandCurrentBlock);
  logseq.Editor.registerSlashCommand("Slashtype: Sync cloud library", () => syncNow(true));

  logseq.App.registerCommandPalette(
    { key: "slashtype-expand-block", label: "Slashtype: Expand /keyword in current block" },
    expandCurrentBlock
  );
  logseq.App.registerCommandPalette(
    { key: "slashtype-save-block", label: "Slashtype: Save current block as snippet" },
    saveCurrentBlockAsSnippet
  );
  logseq.App.registerCommandPalette(
    { key: "slashtype-sync-library", label: "Slashtype: Sync cloud library" },
    () => syncNow(true)
  );

  logseq.onSettingsChanged(() => {
    void syncNow(false);
  });

  if (getApiKey()) {
    await syncNow(false);
  }
}

if (typeof logseq !== "undefined" && typeof logseq.ready === "function") {
  logseq.ready(main).catch(() => {});
}
