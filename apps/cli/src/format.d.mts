/** Typen für die Tests; der Text-Client selbst ist reines JavaScript. */
export function askedQuestion(game: unknown): { text: string; image?: string; options: string[]; hull: boolean; typed: boolean } | null;
export function formatQuestion(game: unknown, question: NonNullable<ReturnType<typeof askedQuestion>>): string;
export function isTypedMove(move: unknown): boolean;
