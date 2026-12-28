import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Something for people who want to know it exactly. Everybody else sees one plain line. */
@Component({
  selector: 'app-fold',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details>
      <summary>{{ label() }}</summary>
      <ng-content />
    </details>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }
    details {
      font-size: 17px;
    }
    summary {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      font-size: var(--text);
      font-weight: 500;
      text-decoration: underline 1.5px;
      text-underline-offset: 5px;
      cursor: pointer;
    }
    summary:hover {
      color: var(--lit);
    }
  `,
})
export class Fold {
  readonly label = input.required<string>();
}
