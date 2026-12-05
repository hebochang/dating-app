export type ChatTransaction = {
  get: <T>(key: string) => Promise<T | undefined>;
  list: <T>(prefix: string) => Promise<T[]>;
  put: (key: string, value: unknown) => Promise<void>;
  remove: (key: string) => Promise<void>;
};
