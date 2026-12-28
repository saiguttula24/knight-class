import type { Note, SealedNote } from '../contract';
import { isUntouched, seal, sealedText, shortSeal } from './seal';

const note: Note = {
  pupil: 'you',
  pattern: 'fork',
  willSee: false,
  text: 'You will overlook the fork at first. In your last 12 games you had 9 chances for a fork, and you saw 3.',
  writtenAt: '2026-12-28T17:00:00.000Z',
};
/** The seal comes from the program sha256sum, so this test does not check our code with our code. */
const known: SealedNote = {
  note,
  secret: '00112233445566778899AABBCCDDEEFF',
  seal: 'B7B6728375C2EB2262219314413E215498B686C4BC29715124A8099682B18B88',
};

describe('the seal', () => {
  it('is the SHA-256 of one line that anybody can put together', async () => {
    expect(sealedText(known)).toBe(
      '2026-12-28T17:00:00.000Z | you | fork | will overlook it | You will overlook the fork at first. ' +
        'In your last 12 games you had 9 chances for a fork, and you saw 3. | 00112233445566778899AABBCCDDEEFF',
    );
    expect(await isUntouched(known)).toBe(true);
  });

  it('fits the note that was sealed', async () => {
    const sealed = await seal(note);
    expect(sealed.note).toEqual(note);
    expect(sealed.seal).toMatch(/^[0-9A-F]{64}$/);
    expect(sealed.secret).toMatch(/^[0-9A-F]{32}$/);
    expect(await isUntouched(sealed)).toBe(true);
  });

  it('no longer fits if anything was changed', async () => {
    const changes: Partial<Note>[] = [
      { willSee: true },
      { pupil: 'practice' },
      { pattern: 'pin' },
      { text: note.text.replace('saw 3', 'saw 4') },
      { writtenAt: '2026-12-28T17:00:00.001Z' },
    ];
    for (const change of changes) {
      expect(await isUntouched({ ...known, note: { ...note, ...change } })).toBe(false);
    }
    const secret = known.secret.replace('00', '01');
    expect(await isUntouched({ ...known, secret })).toBe(false);
  });

  it('is another one for the same words, so nobody can guess the note from it', async () => {
    const [one, two] = [await seal(note), await seal(note)];
    expect(one.secret).not.toBe(two.secret);
    expect(one.seal).not.toBe(two.seal);
  });

  it('has a short form with eight digits', () => {
    expect(shortSeal('7F3A91C2' + '0'.repeat(56))).toBe('7F3A 91C2');
  });
});
