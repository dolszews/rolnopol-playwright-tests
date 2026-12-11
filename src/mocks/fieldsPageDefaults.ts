import { API_ROUTES } from '@src/config/routes';
import type { MockApi } from './mockApi';

const MOCK_USER = { id: 1, email: 'mock.farmer@test.local', displayedName: 'Mock Farmer', isActive: true };

/**
 * Neutral answers for every call the fields page makes on load besides GET /fields
 * (found by running it behind the unmocked-call guard). Tests then override only what they test.
 */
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
