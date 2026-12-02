import { LitElement, html, css, nothing } from "../vendor/lit.js";
import { baseStyles } from "./styles.js";
import { icon } from "./controls.js";

export class AkDialog extends LitElement {
  static properties = {
    open: { type: Boolean, reflect: true },
    heading: { type: String },
    wide: { type: Boolean },
  };

  static styles = [
    baseStyles,
    css`
      :host { display: contents; }
      .backdrop {
        position: fixed; inset: 0; z-index: 10; background: rgba(0, 0, 0, 0.45);
        display: flex; align-items: center; justify-content: center; padding: 24px;
      }
      .box {
        background: var(--ak-card); color: var(--ak-text); border-radius: 16px; width: 100%; max-width: 520px;
        max-height: calc(100vh - 48px); display: flex; flex-direction: column; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
      }
      :host([wide]) .box { max-width: 760px; }
      header { display: flex; align-items: center; gap: 8px; padding: 16px 16px 8px 24px; }
      header h2 { flex: 1; font-size: 18px; font-weight: 400; }
      .body { padding: 8px 24px 16px; overflow-y: auto; }
      footer { display: flex; gap: 8px; justify-content: flex-end; padding: 12px 16px 16px; border-top: 1px solid var(--ak-border); flex-wrap: wrap; }
      footer ::slotted([slot="footer-start"]) { margin-right: auto; }
      @media (max-width: 600px) {
        .backdrop { padding: 0; align-items: stretch; }
        .box { max-width: none; max-height: none; height: 100%; border-radius: 0; }
        :host([wide]) .box { max-width: none; }
      }
    `,
  ];

  render() {
    if (!this.open) return nothing;
    return html`<div class="backdrop" @click=${(e) => e.target === e.currentTarget && this._close()}>
      <div class="box" role="dialog" aria-modal="true" aria-label=${this.heading}>
        <header>
          <h2>${this.heading}</h2>
          <button class="btn icon-only" title="Chiudi" @click=${this._close}>${icon("close")}</button>
        </header>
        <div class="body"><slot></slot></div>
        <footer><slot name="footer-start"></slot><slot name="footer"></slot></footer>
      </div>
    </div>`;
  }

  _close() {
    this.dispatchEvent(new CustomEvent("close"));
  }
}

customElements.define("ak-dialog", AkDialog);
