export interface Snippet {
  keyword: string;
  name: string;
  text: string;
}

export interface ExpandVars {
  date?: string;
  time?: string;
  datetime?: string;
  clipboard?: string;
  page?: string;
}

export const VERSION = "1.0.0";
export const FREE_LOCAL_LIMIT = 20;
export const DEFAULT_API_BASE = "https://slashtype.co";

export const DEFAULT_SNIPPETS: Snippet[] = [
  {
    keyword: "/meeting",
    name: "Meeting notes",
    text: "Meeting — {date}\n- Attendees: \n- Agenda:\n- Decisions:\n- TODO Next steps",
  },
  {
    keyword: "/daily",
    name: "Daily review",
    text: "Daily plan ({date})\n- Top priority:\n- Follow-ups:\n- Notes:",
  },
  {
    keyword: "/todo",
    name: "Dated task",
    text: "TODO  ({date})",
  },
  {
    keyword: "/summary",
    name: "Executive summary",
    text: "Context: \nKey takeaway: \nAction required: ",
  },
  {
    keyword: "/email",
    name: "Follow-up draft",
    text: "Hi ,\n\nThanks for taking the time today. Here are the key takeaways and next steps:\n\nBest,",
  },
  {
    keyword: "/standup",
    name: "Daily standup",
    text: "Yesterday:\n- \nToday:\n- \nBlockers:\n- None",
  },
  {
    keyword: "/date",
    name: "ISO date",
    text: "{date}",
  },
  {
    keyword: "/shrug",
    name: "Shrug",
    text: "¯\\_(ツ)_/¯",
  },
];

export function normalizeLineEndings(text: unknown): string {
  if (typeof text !== "string") return "";
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function normalizeKeyword(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let trimmed = raw.trim();
  if (!trimmed || trimmed === "/") return null;
  if (!trimmed.startsWith("/")) trimmed = "/" + trimmed;
  if (!/^\/[A-Za-z0-9._-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function normalizeSnippets(raw: unknown): Snippet[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Snippet[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const kw = normalizeKeyword(rec.keyword ?? rec.trigger ?? rec.shortcut);
    const text = normalizeLineEndings(rec.text ?? rec.body ?? rec.content ?? "");
    if (!kw || !text) continue;
    const key = kw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const rawName = rec.name ?? rec.title;
    const name = typeof rawName === "string" && rawName.trim() ? rawName.trim() : kw;
    out.push({ keyword: kw, name, text });
  }
  return out;
}

const BOUNDARY_CHARS = new Set([
  " ", "\t", "\n", "(", "[", "{", "<", '"', "'", "`", ".", ",", ";", ":", "!", "?", "-", ">",
]);

export function parseTrailingKeyword(blockText: string): { keyword: string; start: number; end: number } | null {
  if (!blockText) return null;
  const trimmedRight = blockText.replace(/[ \t]+$/, "");
  if (!trimmedRight) return null;
  const m = /(\/[A-Za-z0-9._-]+)$/.exec(trimmedRight);
  if (!m) return null;
  const keyword = m[1];
  const start = m.index;
  const prev = start > 0 ? trimmedRight[start - 1] : undefined;
  if (prev !== undefined && !BOUNDARY_CHARS.has(prev)) return null;
  return { keyword, start, end: trimmedRight.length };
}

export function findSnippet(snippets: Snippet[], keyword: string): Snippet | null {
  if (!keyword) return null;
  const lower = keyword.toLowerCase();
  let fallback: Snippet | null = null;
  for (const s of snippets) {
    if (s.keyword === keyword) return s;
    if (!fallback && s.keyword.toLowerCase() === lower) fallback = s;
  }
  return fallback;
}

function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export function expandSnippetText(body: string, vars: ExpandVars = {}, now: Date = new Date()): string {
  const dateStr = vars.date ?? `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const timeStr = vars.time ?? `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const datetimeStr = vars.datetime ?? `${dateStr} ${timeStr}`;
  const clipStr = normalizeLineEndings(vars.clipboard ?? "");
  const pageStr = vars.page ?? "";

  let text = normalizeLineEndings(body);
  text = text.split("{date}").join(dateStr);
  text = text.split("{time}").join(timeStr);
  text = text.split("{datetime}").join(datetimeStr);
  text = text.split("{clipboard}").join(clipStr);
  text = text.split("{filename}").join(pageStr);
  text = text.split("{page}").join(pageStr);
  text = text.split("{cursor}").join("");
  return text;
}

export function expandBlockKeyword(
  blockContent: string,
  snippets: Snippet[],
  vars: ExpandVars = {},
  now: Date = new Date()
): { expanded: string; snippet: Snippet } | null {
  const parsed = parseTrailingKeyword(blockContent);
  if (!parsed) return null;
  const snippet = findSnippet(snippets, parsed.keyword);
  if (!snippet) return null;
  const replacement = expandSnippetText(snippet.text, vars, now);
  const expanded = blockContent.slice(0, parsed.start) + replacement + blockContent.slice(parsed.end);
  return { expanded, snippet };
}

export async function fetchCloudSnippets(
  apiBase: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: true; snippets: Snippet[] } | { ok: false; error: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: "Add a Slashtype app key in plugin settings first." };
  const base = (apiBase || DEFAULT_API_BASE).replace(/\/+$/, "");
  try {
    const res = await fetchFn(`${base}/api/v1/snippets`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        "X-Slashtype-App": "logseq",
      },
    });
    const body = (await res.json().catch(() => null)) as { snippets?: unknown[]; error?: string } | unknown[] | null;
    if (!res.ok) {
      const msg = (body && !Array.isArray(body) && body.error) || `Sync failed (HTTP ${res.status}).`;
      return { ok: false, error: msg };
    }
    const list = Array.isArray(body) ? body : body?.snippets ?? [];
    return { ok: true, snippets: normalizeSnippets(list) };
  } catch {
    return { ok: false, error: "Could not reach slashtype.co." };
  }
}

export async function pushCloudSnippet(
  apiBase: string,
  apiKey: string,
  snippet: Snippet,
  fetchFn: typeof fetch = fetch
): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, error: "Not connected." };
  const base = (apiBase || DEFAULT_API_BASE).replace(/\/+$/, "");
  try {
    const res = await fetchFn(`${base}/api/v1/snippets`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Slashtype-App": "logseq",
      },
      body: JSON.stringify({
        keyword: snippet.keyword,
        name: snippet.name || snippet.keyword,
        text: normalizeLineEndings(snippet.text),
      }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      return { ok: false, error: body?.error || `Cloud save failed (HTTP ${res.status}).` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach slashtype.co." };
  }
}
