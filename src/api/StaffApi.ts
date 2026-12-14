import { API_ROUTES } from '@src/config/routes';
import { type ApiResponse, BaseApiClient } from './BaseApiClient';
import type { NewStaffMember, StaffMember } from './models';

export class StaffApi extends BaseApiClient {
  list(): Promise<ApiResponse<StaffMember[]>> {
    return this.send('GET', API_ROUTES.staff);
  }

  create(member: NewStaffMember): Promise<ApiResponse<StaffMember>> {
    return this.send('POST', API_ROUTES.staff, member);
  }

  remove(id: StaffMember['id']): Promise<ApiResponse<unknown>> {
    return this.send('DELETE', API_ROUTES.staffMember(id));
  }
}
