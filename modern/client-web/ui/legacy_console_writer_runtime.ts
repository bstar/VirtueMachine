/**
 * The original console text path (seg_0C9C.c CON_printf / CON_puts / CON_putch),
 * reduced to the text it produces. Output characters are font codes: the rune
 * font sets bit 7 (CON_putch0 with attr 8), and "^x" yields control glyph x & 0x1f,
 * which the u6.ch text renderer draws directly.
 *
 * Not modelled: '*' waits for a key before continuing (the ledger shows the whole
 * text at once), '@' only recolours keywords, and "#n" / "$n" read conversation
 * variables, which Look text never uses. '`' capitalises the next character only
 * in a window that enables it (attr 4, the message console), given `capitalise`.
 */
export class LegacyConsoleWriterRuntime {
  /** D_049D: whether the last printed number was not 1. */
  plural: boolean;
  /** D_2CA8: Gargish text between '&' markers is shown only to those who speak it. */
  readonly speaksGargish: boolean;
  private text = "";
  /** D_057D: the pending marker character. */
  private marker = "";
  /** D_04A3: inside an '&' span. */
  private hidden = false;
  /** attr 8: the rune font. */
  private rune = false;
  /** attr 4: '`' capitalises, as in the message console. */
  private readonly capitalise: boolean;
  /** D_0498: a '`' is pending. */
  private upper = false;

  constructor(args: { plural?: boolean; speaksGargish?: boolean; capitalise?: boolean } = {}) {
    this.plural = args.plural ?? true;
    this.speaksGargish = !!args.speaksGargish;
    this.capitalise = !!args.capitalise;
  }

  get output(): string {
    return this.text;
  }

  /** The output split at newlines, as the ledger stores it. */
  lines(): string[] {
    const lines = this.text.split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    return lines;
  }

  /** CON_putch0: a raw font code, after the rune shift. */
  private putch0(code: number): void {
    let c = code & 0xff;
    if (this.capitalise && this.upper && c >= 0x61 && c <= 0x7a) c -= 0x20;
    this.upper = false;
    if (c === 0) c = 0x0a;
    if (this.rune && c > 0x20) c |= 0x80;
    this.text += String.fromCharCode(c);
  }

  putch(ch: string): void {
    if (ch !== "&" && this.hidden && !this.speaksGargish) return;
    switch (ch) {
      case "#": case "$": case "%": case "/": case "@": case "\\": case "^":
        this.marker = ch;
        return;
      case "*":
        return;
      case "`":
        this.upper = true;
        return;
      case "&":
        this.hidden = !this.hidden;
        return;
      case "<":
        this.rune = true;
        return;
      case ">":
        this.rune = false;
        return;
    }
    const code = ch.charCodeAt(0);
    const letter = /^[A-Za-z]$/.test(ch);
    switch (this.marker) {
      case "/":
      case "\\": {
        const printed = this.marker === "/" ? !this.plural : this.plural;
        if (!letter || printed) this.putch0(code);
        if (!letter) this.marker = "";
        return;
      }
      case "^":
        this.putch0(this.rune ? (code & 0x1f) | 0x80 : code & 0x1f);
        this.marker = "";
        return;
      case "@":
        if (" ,.:;!?'-\"\n".includes(ch)) this.marker = "";
        break;
      case "#": case "$":
        // Variable lookups; see the class comment.
        this.marker = "";
        return;
    }
    this.putch0(code);
  }

  puts(text: string): void {
    for (const ch of String(text)) this.putch(ch);
  }

  /** CON_printf with %d / %u / %o / %x (which set the plural flag), %c, %s, flags '0' / '-' and a width. */
  printf(format: string, ...args: Array<number | string>): void {
    let next = 0;
    for (let i = 0; i < format.length;) {
      const ch = format[i++];
      if (ch !== "%") {
        this.putch(ch);
        continue;
      }
      let spec = format[i++] ?? "";
      let pad = " ";
      let left = false;
      while (spec === "0" || spec === "-") {
        if (spec === "0") pad = "0";
        else left = true;
        spec = format[i++] ?? "";
      }
      let width = 0;
      while (spec >= "0" && spec <= "9" && spec !== "") {
        width = (width * 10) + Number(spec);
        spec = format[i++] ?? "";
      }
      let field = "";
      // CON_printf pads by the converted length, which %c and unknown conversions leave at 0.
      let measured = true;
      switch (spec.toLowerCase()) {
        case "d": case "u": case "o": case "x": {
          const n = Number(args[next++]) & 0xffff;
          const lower = spec.toLowerCase();
          field = lower === "d" ? String((n << 16) >> 16)
            : lower === "o" ? n.toString(8)
              : lower === "x" ? n.toString(16).toUpperCase()
                : String(n);
          this.plural = n !== 1;
          break;
        }
        case "c":
          field = String(args[next++] ?? "").charAt(0);
          measured = false;
          break;
        case "s":
          field = String(args[next++] ?? "");
          break;
        default:
          // An unknown conversion prints its character raw, bypassing markers: "%\\" in runes.
          this.putch0(spec.charCodeAt(0) || 0x0a);
          measured = false;
      }
      if (left) this.puts(field);
      for (let p = measured ? field.length : 0; p < width; p += 1) this.putch0(pad.charCodeAt(0));
      if (!left) this.puts(field);
    }
  }
}
