/** Letters and digits only, lower case, in any script; "Anna's" and "annas" compare equal. */
export const normaliseWord = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
