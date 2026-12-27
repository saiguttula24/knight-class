import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Under everything: how it works, what it cannot do, the license and who built it. */
@Component({
  selector: 'app-about',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './about.html',
  styleUrl: './about.css',
})
export class About {}
