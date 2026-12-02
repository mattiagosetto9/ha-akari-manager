import { css } from "../vendor/lit.js";

export const baseStyles = css`
  :host {
    --ak-bg: var(--primary-background-color, #fafafa);
    --ak-card: var(--card-background-color, #fff);
    --ak-text: var(--primary-text-color, #212121);
    --ak-muted: var(--secondary-text-color, #727272);
    --ak-border: var(--divider-color, rgba(0, 0, 0, 0.12));
    --ak-primary: var(--primary-color, #009ac7);
    --ak-ok: var(--success-color, #43a047);
    --ak-err: var(--error-color, #db4437);
    --ak-warn: var(--warning-color, #ffa600);
    --ak-radius: var(--ha-card-border-radius, 12px);
    --ak-field-bg: var(--input-fill-color, var(--secondary-background-color, #f5f5f5));
    color: var(--ak-text);
    font-family: var(--ha-font-family-body, Roboto, "Noto Sans", sans-serif);
    font-size: 14px;
    line-height: 1.45;
  }
  * { box-sizing: border-box; }
  h2 { font-size: 16px; font-weight: 500; margin: 0; }
  h3 { font-size: 14px; font-weight: 500; margin: 0; }
  p { margin: 0; }
  .muted { color: var(--ak-muted); }
  .small { font-size: 12px; }
  .mono { font-family: var(--ha-font-family-code, "Roboto Mono", ui-monospace, monospace); font-size: 13px; }

  .card {
    background: var(--ak-card);
    border: 1px solid var(--ak-border);
    border-radius: var(--ak-radius);
    padding: 16px;
  }
  .card-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; min-height: 28px; }
  .card-head h2 { flex: 1; min-width: 0; }
  .card + .card, .stack > * + * { margin-top: 16px; }

  .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); }
  .grid > .card + .card { margin-top: 0; }

  .icon { width: 20px; height: 20px; flex: 0 0 20px; fill: currentColor; }

  button { font: inherit; color: inherit; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    height: 36px; padding: 0 14px; border-radius: 18px; border: 1px solid transparent;
    background: transparent; cursor: pointer; font-weight: 500; white-space: nowrap;
  }
  .btn .icon { width: 18px; height: 18px; flex-basis: 18px; }
  .btn:disabled { opacity: 0.45; cursor: default; }
  .btn.primary { background: var(--ak-primary); color: var(--text-primary-color, #fff); }
  .btn.outline { border-color: var(--ak-border); }
  .btn.text { color: var(--ak-primary); padding: 0 10px; }
  .btn.danger { color: var(--ak-err); border-color: color-mix(in srgb, var(--ak-err) 40%, transparent); }
  .btn.icon-only { width: 36px; padding: 0; }
  .btn:not(:disabled):hover { background: color-mix(in srgb, currentColor 8%, transparent); }
  .btn.primary:not(:disabled):hover { background: color-mix(in srgb, var(--ak-primary) 88%, black); }

  .pill {
    display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border-radius: 12px;
    font-size: 12px; font-weight: 500; white-space: nowrap;
    background: color-mix(in srgb, var(--pill, var(--ak-muted)) 14%, transparent); color: var(--pill, var(--ak-muted));
  }
  .pill.ok { --pill: var(--ak-ok); }
  .pill.err { --pill: var(--ak-err); }
  .pill.warn { --pill: var(--ak-warn); }
  .pill.info { --pill: var(--ak-primary); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }

  .fields { display: grid; gap: 14px 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
  .field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .field.wide { grid-column: 1 / -1; }
  .field > .label { font-size: 12px; font-weight: 500; color: var(--ak-muted); }
  .field .help { font-size: 12px; color: var(--ak-muted); }
  .field .error { font-size: 12px; color: var(--ak-err); }
  .control { position: relative; display: flex; align-items: center; }
  .control .unit { position: absolute; right: 12px; color: var(--ak-muted); pointer-events: none; font-size: 13px; }
  input[type="text"], select {
    width: 100%; height: 40px; padding: 0 12px; border-radius: 8px;
    border: 1px solid var(--ak-border); background: var(--ak-field-bg); color: var(--ak-text);
    font: inherit; outline: none; min-width: 0;
  }
  .control.has-unit input { padding-right: 40px; }
  input[type="text"]:focus, select:focus { border-color: var(--ak-primary); box-shadow: 0 0 0 1px var(--ak-primary); }
  input[readonly] { color: var(--ak-muted); background: transparent; }
  input.invalid { border-color: var(--ak-err); }

  .toggle-row { display: flex; align-items: center; gap: 12px; min-height: 40px; cursor: pointer; }
  .toggle-row .text { flex: 1; min-width: 0; }
  .toggle-row .text .label { font-weight: 500; }
  .switch { position: relative; flex: 0 0 36px; width: 36px; height: 20px; }
  .switch input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
  .switch .track { position: absolute; inset: 3px 0; border-radius: 7px; background: var(--ak-muted); opacity: 0.5; transition: 0.15s; }
  .switch .thumb {
    position: absolute; top: 0; left: 0; width: 20px; height: 20px; border-radius: 50%;
    background: var(--ak-card); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); transition: 0.15s;
  }
  .switch input:checked ~ .track { background: var(--ak-primary); opacity: 0.5; }
  .switch input:checked ~ .thumb { left: 16px; background: var(--ak-primary); }
  .switch input:disabled ~ * { opacity: 0.4; }
  .switch input:focus-visible ~ .thumb { outline: 2px solid var(--ak-primary); outline-offset: 2px; }

  details.advanced { margin-top: 14px; }
  details.advanced > summary { cursor: pointer; color: var(--ak-primary); font-weight: 500; list-style: none; }
  details.advanced > summary::-webkit-details-marker { display: none; }
  details.advanced > .fields { margin-top: 12px; }

  .notice { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; font-size: 13px; align-items: flex-start; }
  .notice .icon { margin-top: 1px; }
  .notice.warn { background: color-mix(in srgb, var(--ak-warn) 14%, transparent); }
  .notice.err { background: color-mix(in srgb, var(--ak-err) 12%, transparent); }
  .notice.info { background: color-mix(in srgb, var(--ak-primary) 10%, transparent); }
  .notice.ok { background: color-mix(in srgb, var(--ak-ok) 12%, transparent); }

  .empty { text-align: center; padding: 32px 16px; color: var(--ak-muted); }

  .pin-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 0.9fr); gap: 8px; }
  .pin-row:has(> :only-child) { grid-template-columns: 1fr; }
  .field.has-error select { border-color: var(--ak-err); }

  @media (max-width: 600px) {
    input[type="text"], select { font-size: 16px; }
  }
`;
