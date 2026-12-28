import { ChangeDetectionStrategy, Component, model } from '@angular/core';
import type { View } from './contract';

/** The board in 3D or 2D. What is chosen is lit. */
@Component({
  selector: 'app-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="group" aria-label="View of the board">
      @for (one of views; track one) {
        <button type="button" [attr.aria-pressed]="view() === one" (click)="view.set(one)">
          {{ one.toUpperCase() }}
        </button>
      }
    </div>
  `,
  styles: `
    div {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      border-radius: 26px;
      background: rgb(246 239 229 / 0.1);
    }
    button {
      min-width: 68px;
      min-height: 44px;
      padding: 0 16px;
      border: 0;
      border-radius: 22px;
      background: none;
      font-size: 17px;
      font-weight: 600;
    }
    button[aria-pressed='true'] {
      background: var(--lit);
      color: var(--on-lit);
    }
    @media (max-width: 760px), (max-height: 500px) {
      button {
        min-width: 48px;
        padding: 0 8px;
        font-size: 16px;
      }
    }
  `,
})
export class Switch {
  readonly view = model.required<View>();
  protected readonly views: View[] = ['3d', '2d'];
}
