type Kid = Node | string | number | null | undefined | false | Kid[];
type Attrs = Record<string, unknown> | null;
/** Build an element. Text always goes in as text, never as markup: board lines come from outside this file. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, a?: Attrs, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); for (const [k, v] of Object.entries(a ?? {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'value') (e as unknown as HTMLInputElement).value = String(v); else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : String(v)); }
  const add = (k: Kid) => { if (Array.isArray(k)) k.forEach(add); else if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k)); }; add(kids); return e;
}
export const link = (href: string, text: string) => /^https:\/\//.test(href) ? h('a', { href, target: '_blank', rel: 'noreferrer noopener' }, text) : h('span', null, text);
export const svg = (s: string, cls = '') => { const t = document.createElement('template'); t.innerHTML = s.trim(); const e = t.content.firstElementChild as SVGElement; if (cls) e.setAttribute('class', cls); return e; };
export const ago = (iso: string | null | undefined, now = Date.now()) => { if (!iso) return 'not known'; const m = Math.max(0, (now - Date.parse(iso)) / 60000); if (Number.isNaN(m)) return iso; return m < 1 ? 'just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 2880 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} days ago`; };
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
