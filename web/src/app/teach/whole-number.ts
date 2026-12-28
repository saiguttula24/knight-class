import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** All 64 digits of a seal in groups of four. The gaps are only drawn, so a copy has none. */
@Component({
  selector: 'app-whole-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>
    @for (group of groups(); track $index) {
      <span>{{ group }}</span><wbr />
    }
  </p>`,
  styles: `
    p {
      max-width: 27em;
      margin-top: 10px;
      font:
        500 17px/1.7 ui-monospace,
        'SF Mono',
        Menlo,
        Consolas,
        monospace;
    }
    span {
      margin-right: 0.7em;
    }
    /* The short form that stands everywhere else */
    span:nth-of-type(-n + 2) {
      color: var(--lit);
    }
  `,
})
export class WholeNumber {
  readonly seal = input.required<string>();
  protected readonly groups = computed(() => this.seal().match(/.{1,4}/g) ?? []);
}
