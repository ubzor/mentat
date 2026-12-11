import { uuidv7 } from "uuidv7";

/** Generate a time-ordered unique id (UUIDv7). */
export const newId = (): string => uuidv7();
