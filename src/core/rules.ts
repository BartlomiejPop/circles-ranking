/**
 * The version of the rules. A server replays a run only with the same rules,
 * so raise it with every change that can change the result of a run.
 * `rules.test.ts` fails for a forgotten one.
 */
export const RULES_VERSION = 1;
