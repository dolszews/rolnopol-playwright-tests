import { API_ROUTES } from '../config/routes';
import { type ApiResponse, BaseApiClient } from './BaseApiClient';
import type { Field, NewField } from './models';

export class FieldsApi extends BaseApiClient {
  list(): Promise<ApiResponse<Field[]>> {
    return this.send('GET', API_ROUTES.fields);
  }

  create(field: NewField): Promise<ApiResponse<Field>> {
    return this.send('POST', API_ROUTES.fields, field);
  }

  update(id: Field['id'], patch: Partial<NewField>): Promise<ApiResponse<Field>> {
    return this.send('PUT', API_ROUTES.field(id), patch);
  }

  remove(id: Field['id']): Promise<ApiResponse<unknown>> {
    return this.send('DELETE', API_ROUTES.field(id));
  }

  /** Rolnopol has no GET /fields/:id, so lookups go through the owner's list. */
  async findByName(name: string): Promise<Field | undefined> {
    const { status, body } = await this.list();
    if (status !== 200) throw new Error(`Listing fields failed: HTTP ${status} ${JSON.stringify(body)}`);
    return body.data?.find((field) => field.name === name);
  }
}
