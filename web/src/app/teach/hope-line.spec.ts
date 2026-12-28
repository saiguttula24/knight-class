import { TestBed } from '@angular/core/testing';
import { HopeLine } from './hope-line';

describe('the line of the estimate', () => {
  function pathsAt(index: number): [whole: string, past: string] {
    const line = TestBed.createComponent(HopeLine);
    line.componentRef.setInput('values', [78, 28, 56, 100]);
    line.componentRef.setInput('index', index);
    line.detectChanges();
    const path = (name: string) =>
      (line.nativeElement as HTMLElement).querySelector(`.${name}`)!.getAttribute('d')!;
    return [path('later'), path('past')];
  }

  it('lies exactly on its dots, however far it has come', () => {
    for (const index of [0, 1, 2]) {
      const [whole, past] = pathsAt(index);
      expect(past.split('C')).toHaveLength(index + 1);
      expect(whole.startsWith(past)).toBe(true);
    }
  });

  it('covers all dots at the end', () => {
    const [whole, past] = pathsAt(3);
    expect(past).toBe(whole);
  });
});
