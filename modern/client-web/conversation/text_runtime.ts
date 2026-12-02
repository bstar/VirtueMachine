export function conversationMacroSymbolToIndex(sym: unknown): number {
  const ch = String(sym || "").toUpperCase();
  if (!ch) return -1;
  if (ch >= "0" && ch <= "9") {
    return ch.charCodeAt(0) - 0x30;
  }
  if (ch >= "A" && ch <= "Z") {
    return ch.charCodeAt(0) - 0x37;
  }
  return -1;
}

export type ConversationVmContext = {
  giveObject?: (pc: number, owner: number, type: number, quality: number, quantity: number) => void;
  /** OP_ADDKARMA and OP_SUBKARMA. */
  changeKarma?: (kind: "add" | "sub", amount: number) => void;
  varStr: string[];
  varInt: number[];
  talkFlags: ConversationTalkFlagMap;
  objNum: number;
};

export type ConversationTalkFlagMap = {
  [key: string]: number;
};

export type ConversationTalkFlagInputMap = {
  [key: string]: unknown;
};

export type ConversationVmContextInput = {
  greeting?: unknown;
  hour?: unknown;
  objNum?: unknown;
  partySize?: unknown;
  player?: unknown;
  talkFlags?: ConversationTalkFlagInputMap | ReadonlyArray<unknown>;
  target?: unknown;
  /** Further #-variables TALK_initTalk sets (seg_16E1), by letter: A D E I K L M O P S W Y. */
  vars?: Readonly<Record<string, unknown>>;
};

export function buildConversationVmContext(input: ConversationVmContextInput | null = null): ConversationVmContext {
  const src = (input && typeof input === "object") ? input : {};
  const varStr = new Array(64).fill("");
  const varInt = new Array(64).fill(0);
  const talkFlags: ConversationTalkFlagMap = Object.create(null);
  const talkFlagsInput = src.talkFlags;
  const hour = Number(src.hour) | 0;
  const timeWord = (hour < 12) ? "morning" : ((hour < 18) ? "afternoon" : "evening");
  const player = String(src.player || "Avatar").trim() || "Avatar";
  const target = String(src.target || "").trim();
  const greeting = String(src.greeting || "milady").trim() || "milady";
  const partySize = Number(src.partySize) | 0;
  if (talkFlagsInput && typeof talkFlagsInput === "object") {
    for (const [key, value] of Object.entries(talkFlagsInput)) {
      talkFlags[String(key)] = Number(value) | 0;
    }
  }
  varStr[conversationMacroSymbolToIndex("G")] = greeting;
  varStr[conversationMacroSymbolToIndex("N")] = target;
  varStr[conversationMacroSymbolToIndex("P")] = player;
  varStr[conversationMacroSymbolToIndex("T")] = timeWord;
  varStr[4] = "Avatar";
  varInt[conversationMacroSymbolToIndex("H")] = hour;
  varInt[conversationMacroSymbolToIndex("G")] = (greeting.toLowerCase() === "milady") ? 1 : 0;
  varInt[conversationMacroSymbolToIndex("N")] = Math.max(0, partySize - 1);
  varInt[conversationMacroSymbolToIndex("O")] = Math.max(0, partySize - 1);
  for (const [sym, value] of Object.entries(src.vars && typeof src.vars === "object" ? src.vars : {})) {
    const idx = conversationMacroSymbolToIndex(sym);
    if (idx >= 10 && idx < varInt.length && Number.isInteger(value)) varInt[idx] = Number(value);
  }
  return {
    varStr,
    varInt,
    talkFlags,
    objNum: Number(src.objNum) | 0
  };
}

export function renderConversationMacrosWithContext(text: unknown, vmContext: Partial<ConversationVmContext> | null = null): string {
  const ctx = (vmContext && typeof vmContext === "object") ? vmContext : {};
  const varStr = Array.isArray(ctx.varStr) ? ctx.varStr : [];
  return String(text || "")
    .replace(/\$([0-9A-Z])/gi, (_m, sym) => {
      const idx = conversationMacroSymbolToIndex(sym);
      if (idx < 0 || idx >= varStr.length) return "";
      return String(varStr[idx] || "");
    })
    .replace(/@([A-Za-z0-9]+)/g, "$1");
}

export function splitConversationInputWords(input: unknown): string[] {
  return String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9?\s]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function conversationWordMatchesPattern(pattern: unknown, word: unknown): boolean {
  const p = String(pattern || "").toLowerCase();
  const w = String(word || "").toLowerCase();
  if (!p || w.length < p.length) {
    return false;
  }
  for (let i = 0; i < p.length; i += 1) {
    const pc = p[i];
    if (pc !== "?" && pc !== w[i]) {
      return false;
    }
  }
  return true;
}

export function conversationKeyMatchesInput(pattern: unknown, input: unknown): boolean {
  const key = String(pattern || "").trim().toLowerCase();
  if (!key) return false;
  if (key === "*") return true;
  const words = splitConversationInputWords(input);
  for (const w of words) {
    if (conversationWordMatchesPattern(key, w)) {
      return true;
    }
  }
  return false;
}
