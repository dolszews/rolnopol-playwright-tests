import { expect, test, type Page } from '@playwright/test';
import { UI_ROUTES } from '@src/config/routes';
import { FieldsPage } from '@src/pages/FieldsPage';

/** Serves `html` for a UI route on the configured baseURL, so no app is needed. */
async function serve(page: Page, path: string, html: string): Promise<void> {
  await page.route(`**${path}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: `<html><body>${html}</body></html>` }),
  );
}

/** Short budgets: these tests wait for something that never happens, so they wait out every timeout. */
const fast = { load: 500, modal: 1_500 };

const addFieldButton = '<button id="openAddFieldModal">Add</button>';

test.describe('FieldsPage', () => {
  test('goto() says the session was not applied when the app redirects to login', async ({ page }) => {
    await serve(page, UI_ROUTES.fields, `<script>location.href = '${UI_ROUTES.login}';</script>`);
    await serve(page, UI_ROUTES.login, '<h1>Login</h1>');

    await expect(new FieldsPage(page, fast).goto()).rejects.toThrow(/not logged in.*seeded session/);
  });

  test('goto() keeps the original error when the page loads but never settles', async ({ page }) => {
    await serve(page, UI_ROUTES.fields, '<ul id="animalsList"></ul>');

    const failure = await new FieldsPage(page, fast).goto().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('toBeVisible');
    expect((failure as Error).message).not.toMatch(/not logged in|session/);
  });

  test('openAddFieldModal() gives up with a clear message when the modal never opens', async ({ page }) => {
    await serve(page, UI_ROUTES.fields, `${addFieldButton}<form id="addFieldForm" hidden></form>`);
    const fieldsPage = new FieldsPage(page, fast);
    await page.goto(UI_ROUTES.fields);

    await expect(fieldsPage.openAddFieldModal()).rejects.toThrow(/add-field modal did not open/);
  });

  test('openAddFieldModal() does not click again once the modal covers the button', async ({ page }) => {
    await serve(
      page,
      UI_ROUTES.fields,
      `${addFieldButton}<div style="position: fixed; inset: 0"><form id="addFieldForm">
        <label for="fieldName">Field Name</label><input id="fieldName" autofocus></form></div>`,
    );
    const fieldsPage = new FieldsPage(page, fast);
    await page.goto(UI_ROUTES.fields);

    await expect(fieldsPage.openAddFieldModal()).resolves.toBeUndefined();
  });

  test('openAddFieldModal() gives up with a clear message when the name input never gets focus', async ({
    page,
  }) => {
    await serve(
      page,
      UI_ROUTES.fields,
      `${addFieldButton}<form id="addFieldForm"><label for="fieldName">Field Name</label><input id="fieldName"></form>`,
    );
    const fieldsPage = new FieldsPage(page, fast);
    await page.goto(UI_ROUTES.fields);

    await expect(fieldsPage.openAddFieldModal()).rejects.toThrow(/never focused the name input/);
  });
});
