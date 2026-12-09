/**
 * Single source of truth for every Rolnopol URL the framework touches.
 * Specs and page objects import from here: never hard-code a path elsewhere.
 */
export const API_ROUTES = {
  health: '/api/v1/healthcheck',
  register: '/api/v1/register',
  login: '/api/v1/login',
  profile: '/api/v1/users/profile',
  fields: '/api/v1/fields',
  field: (id: string | number) => `/api/v1/fields/${id}`,
  fieldsAssign: '/api/v1/fields/assign',
  fieldsDistricts: '/api/v1/fields/districts',
  authorization: '/api/v1/authorization',
  featureFlags: '/api/v1/feature-flags',
  staff: '/api/v1/staff',
  animals: '/api/v1/animals',
  animalTypes: '/api/v1/animals/types',
  mapDistricts: '/api/v1/map/districts',
  version: '/api/version',
} as const;

export const UI_ROUTES = {
  register: '/register.html',
  login: '/login.html',
  profile: '/profile.html',
  fields: '/staff-fields-main.html',
} as const;
