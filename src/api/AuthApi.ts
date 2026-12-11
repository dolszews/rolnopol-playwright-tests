import { API_ROUTES } from '@src/config/routes';
import { type ApiResponse, BaseApiClient } from './BaseApiClient';
import type { AuthData, NewUser } from './models';

export class AuthApi extends BaseApiClient {
  register(user: NewUser): Promise<ApiResponse<AuthData>> {
    return this.send('POST', API_ROUTES.register, user);
  }

  login(email: string, password: string): Promise<ApiResponse<AuthData>> {
    return this.send('POST', API_ROUTES.login, { email, password });
  }

  /** Deletes the account the token belongs to. */
  deleteProfile(token: string): Promise<ApiResponse<unknown>> {
    return this.send('DELETE', API_ROUTES.profile, undefined, token);
  }
}
