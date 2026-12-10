/** Envelope every Rolnopol API response is wrapped in. */
export type ApiEnvelope<T> = {
  success: boolean;
  timestamp: string;
  data?: T;
  error?: string;
  message?: string;
};

export type NewUser = {
  email: string;
  displayedName: string;
  password: string;
};

export type User = {
  id: number | string;
  email: string;
  displayedName: string;
};

export type AuthData = {
  user: User;
  token: string;
  expiration?: { hours: number };
  loginTime?: string;
};

export type NewField = {
  name: string;
  area: number;
};

export type Field = NewField & { id: number | string };
