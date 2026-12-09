/** Envelope every Rolnopol API response is wrapped in. */
export interface ApiEnvelope<T> {
  success: boolean;
  timestamp: string;
  data?: T;
  error?: string;
  message?: string;
}

export interface NewUser {
  email: string;
  displayedName: string;
  password: string;
}

export interface User {
  id: number | string;
  email: string;
  displayedName: string;
}

export interface AuthData {
  user: User;
  token: string;
  expiration?: { hours: number };
  loginTime?: string;
}

export interface NewField {
  name: string;
  area: number;
}

export type Field = NewField & { id: number | string };
