import { InjectionToken } from '@angular/core';
import { createOpponent } from './opponent';
import * as reader from './reader';

export { Letter } from './letter/letter';
export { isUntouched, sealedText, shortSeal } from './reader';
export { Table } from './table/table';

/** The parts that decide something. The page knows them only from here, and tests can bring others. */
export const PARTS = new InjectionToken('The opponent and the reader', {
  providedIn: 'root',
  factory: () => ({ createOpponent, ...reader }),
});
