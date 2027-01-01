/** `1 mesa`, `3 mesas`. */
export const count = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;
