import { API_ROUTES } from '@src/config/routes';
import type { MockApi } from './mockApi';

const MOCK_USER = { id: 1, email: 'mock.farmer@test.local', displayedName: 'Mock Farmer', isActive: true };

/** Every call the page makes on load besides GET /fields, answered neutrally. */
export async function mockFieldsPageDefaults(api: MockApi): Promise<void> {
  await api.json(API_ROUTES.authorization, MOCK_USER);
  await api.json(API_ROUTES.featureFlags, { flags: {} });
  await api.json(API_ROUTES.staff, []);
  await api.json(API_ROUTES.fieldsAssign, []);
  await api.json(API_ROUTES.fieldsDistricts, {});
  await api.json(API_ROUTES.animals, []);
  await api.json(API_ROUTES.animalTypes, {});
  // These two answer without the { success, data } envelope in the real app.
  await api.raw(API_ROUTES.mapDistricts, []);
  await api.raw(API_ROUTES.version, { version: 'mock' });
}
