import { describe, expect, it } from 'vitest';
import { readHostMessage } from './messages';

const run = { circles: 1, type: 'run', requestId: 5, runId: 'r-1', seed: 9 };
const noRun = { circles: 1, type: 'noRun', requestId: 5 };
const accepted = {
  circles: 1,
  type: 'runResult',
  runId: 'r-1',
  accepted: true,
  score: 100,
  place: 3,
};
const page = {
  circles: 1,
  type: 'host',
  name: 'Example',
  hasRanking: true,
  drawsRanking: true,
  note: 'Just a game.',
  cardTexts: { score: 'Score', level: 'Level', streak: 'Best streak' },
  login: { note: 'Log in to climb.', button: 'Log in' },
};
const refused = {
  circles: 1,
  type: 'runResult',
  runId: 'r-1',
  accepted: false,
  reason: 'Too late',
};

describe('a message of the host', () => {
  it.each([run, noRun, accepted, { ...accepted, place: null }, refused, page])(
    'is read: %o',
    message => {
      expect(readHostMessage(message)).toEqual(message);
    }
  );

  it('has no list from an older page, or without a ranking', () => {
    const older = { ...page, drawsRanking: undefined };
    const off = { ...page, hasRanking: false };
    for (const message of [older, off]) {
      expect(readHostMessage(message)).toMatchObject({ drawsRanking: false });
    }
  });

  it('has no note when it is missing or too long', () => {
    for (const note of [undefined, 7, 'x'.repeat(201)]) {
      expect(readHostMessage({ ...page, note })).toMatchObject({ note: '' });
    }
  });

  it('shares nothing when a word of the picture is missing or too long', () => {
    for (const streak of [undefined, 7, ' ', 'x'.repeat(31)]) {
      const cardTexts = { ...page.cardTexts, streak };
      expect(readHostMessage({ ...page, cardTexts })).toMatchObject({
        cardTexts: null,
      });
    }
  });

  it('has no login button when a text is missing or too long', () => {
    for (const button of [undefined, 7, ' ', 'x'.repeat(31)]) {
      const login = { ...page.login, button };
      expect(readHostMessage({ ...page, login })).toMatchObject({
        login: null,
      });
    }
  });

  it('loses all fields that the game does not know', () => {
    const extra = { token: 'secret', userName: 'somebody' };
    expect(readHostMessage({ ...run, ...extra })).toEqual(run);
    expect(readHostMessage({ ...noRun, ...extra })).toEqual(noRun);
    expect(readHostMessage({ ...accepted, ...extra })).toEqual(accepted);
    expect(readHostMessage({ ...refused, ...extra })).toEqual(refused);
    expect(readHostMessage({ ...page, ...extra })).toEqual(page);
  });

  it.each([
    undefined,
    null,
    'run',
    [],
    {},
    { ...run, circles: 2 },
    { ...run, type: 'other' },
    { ...run, requestId: '5' },
    { ...run, runId: '' },
    { ...run, runId: 'a b' },
    { ...run, runId: 'x'.repeat(101) },
    { ...run, seed: -1 },
    { ...run, seed: 1.5 },
    { ...run, seed: 2 ** 32 },
    { ...noRun, requestId: undefined },
    { ...accepted, runId: undefined },
    { ...accepted, accepted: 'yes' },
    { ...accepted, score: NaN },
    { ...accepted, place: 0 },
    { ...accepted, place: undefined },
    { ...refused, reason: '' },
    { ...page, name: ' ' },
    { ...page, name: 'x'.repeat(31) },
    { ...page, name: undefined },
    { ...page, hasRanking: 'yes' },
    { ...refused, reason: 'x'.repeat(201) },
    { ...refused, reason: 7 },
  ])('is refused: %o', message => {
    expect(readHostMessage(message)).toBeNull();
  });
});
