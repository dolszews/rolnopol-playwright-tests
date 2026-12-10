import { expect, test, type Page } from '@playwright/test';
import { UI_ROUTES } from '@src/config/routes';
import { FieldsPage } from '@src/pages/FieldsPage';

/** Serves `html` for a UI route on the configured baseURL, so no app is needed. */
async function serve(page: Page, path: string, html: string): Promise<void> {
  await page.route(`**${path}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: `<html><body>${html}</body></html>` }),
  );
}

test.describe('FieldsPage', () => {
  test('goto() says the session was not applied when the app redirects to login', async ({ page }) => {
    await serve(page, UI_ROUTES.fields, `<script>location.href = '${UI_ROUTES.login}';</script>`);
    await serve(page, UI_ROUTES.login, '<h1>Login</h1>');

    await expect(new FieldsPage(page).goto()).rejects.toThrow(/not logged in.*seeded session/);
  });

  test('openAddFieldModal() gives up with a clear message when the modal never opens', async ({ page }) => {
    test.setTimeout(25_000);
    await serve(
      page,
      UI_ROUTES.fields,
      '<button id="openAddFieldModal">Add</button><form id="addFieldForm" hidden></form>',
    );
    const fieldsPage = new FieldsPage(page);
    await page.goto(UI_ROUTES.fields);

    await expect(fieldsPage.openAddFieldModal()).rejects.toThrow(/add-field modal did not open/);
  });
});
