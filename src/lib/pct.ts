/** Classe CSS per una percentuale (0–100, arrotondata): niente stili inline, compatibile con la Content-Security-Policy */
export const pct = (v: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(v) ? v : 0)));
export const wCls = (v: number) => `w-${pct(v)}`;
export const hCls = (v: number) => `hp-${pct(v)}`;
export const pCls = (v: number) => `pv-${pct(v)}`;
/** JSON da inserire in <script type="application/json">: neutralizza "</script>" */
export const jsonScript = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
