import { expect, type Locator, type Page } from '@playwright/test';
import type { NewField } from '@src/api/models';
import { UI_ROUTES } from '@src/config/routes';
import { BasePage } from './BasePage';

/**
 * Wait budgets in ms. The defaults suit the real app; the page object's own unit tests lower them,
 * because they wait for things that never happen.
 */
export type FieldsPageTimeouts = {
  /** Page settled after `goto()`. Default: the `expect` timeout. */
  load?: number;
  /** Add-field modal opening, and then focusing the name input. */
  modal?: number;
};

/**
 * Staff & fields page. It has no data-testid attributes, so this object falls back to
 * labels/roles where possible and to element ids otherwise; keep those ids here only.
 */
export class FieldsPage extends BasePage {
  protected readonly path = UI_ROUTES.fields;
  private readonly timeouts: FieldsPageTimeouts & { modal: number };

  constructor(page: Page, timeouts: FieldsPageTimeouts = {}) {
    super(page);
    this.timeouts = { modal: 10_000, ...timeouts };
  }

  readonly fieldsList: Locator = this.page.locator('#fieldsList');
  readonly animalsList: Locator = this.page.locator('#animalsList');
  readonly fieldRows: Locator = this.fieldsList.locator('li');
  readonly openAddFieldButton: Locator = this.page.locator('#openAddFieldModal');
  readonly addFieldForm: Locator = this.page.locator('#addFieldForm');
  readonly nameInput: Locator = this.addFieldForm.getByLabel('Field Name', { exact: true });
  readonly areaInput: Locator = this.addFieldForm.getByLabel('Area (ha)', { exact: true });
  readonly submitAddFieldButton: Locator = this.addFieldForm.getByRole('button', { name: 'Add Field' });
  readonly emptyState: Locator = this.listMessage('No fields found.');
  /** Generic message the page shows when loading throws (network error or 5xx). */
  readonly loadError: Locator = this.listMessage('Error loading fields.');

  /**
   * Opens the page and waits until its init sequence has finished rendering. Without a valid session
   * the app redirects to login; that is reported as such instead of as a missing list.
   */
  override async goto(): Promise<void> {
    await super.goto();
    try {
      await this.waitUntilLoaded();
    } catch (error) {
      if (this.isCurrentUrl(new URL(this.page.url()))) throw error;
      throw new Error(
        `Fields page redirected to ${this.page.url()}: not logged in, the seeded session was not applied ` +
          '(check that BASE_URL matches where the app is served)',
        { cause: error },
      );
    }
  }

  /**
   * The page renders fields, then staff, then animals, and re-renders the field list
   * in between. A settled animals list means the field list will not change again.
   */
  async waitUntilLoaded(): Promise<void> {
    await expect(this.animalsList.locator('li').filter({ hasNotText: 'Loading...' }).first()).toBeVisible({
      timeout: this.timeouts.load,
    });
  }

  async addField(field: NewField): Promise<void> {
    await this.openAddFieldModal();
    await this.nameInput.fill(field.name);
    await this.areaInput.fill(String(field.area));
    await this.submitAddFieldButton.click();
  }

  /**
   * Two races in the app's add-field flow (staff-fields-main.js):
   * - `init()` binds the button in `_setupModals()` after the lists render, so an early click can
   *   do nothing: click again until the form shows.
   * - The click handler awaits the districts lookup and only then focuses the name input; typing
   *   before that lets the focus jump back mid-fill (the area ends up in the name). The focus is
   *   the handler's last step, so wait for it.
   * Every wait is bounded (the config sets no action or toPass timeout), so a broken flow fails with
   * a message about the modal instead of a bare test timeout. The focus wait allows for the handler's
   * two sequential districts calls.
   */
  async openAddFieldModal(): Promise<void> {
    await expect(async () => {
      await this.openAddFieldButton.click({ timeout: 1_000 });
      await expect(this.addFieldForm).toBeVisible({ timeout: 1_000 });
    }, 'add-field modal did not open').toPass({ timeout: this.timeouts.modal });
    await expect(this.nameInput, 'add-field modal never focused the name input').toBeFocused({
      timeout: this.timeouts.modal,
    });
  }

  fieldRow(name: string): Locator {
    return this.fieldRows.filter({ hasText: name });
  }

  listMessage(text: string): Locator {
    return this.fieldRows.filter({ hasText: text });
  }
}
