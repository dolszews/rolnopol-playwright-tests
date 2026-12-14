import { expect, type Locator, type Page } from '@playwright/test';
import type { NewField } from '@src/api/models';
import { UI_ROUTES } from '@src/config/routes';
import { BasePage } from './BasePage';

// In ms. Unit tests lower them: they wait for things that never happen.
export type FieldsPageTimeouts = {
  load?: number;
  modal?: number;
};

// No data-testid on this page: ids where no role or label fits.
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
  readonly addFieldMessage: Locator = this.addFieldForm.locator('#fieldMessage');
  // The page has a second #fieldMessage, under the field list and so behind the open modal.
  readonly messageBehindModal: Locator = this.page.locator('#fieldMessage.message-modern');
  readonly emptyState: Locator = this.listMessage('No fields found.');
  readonly loadError: Locator = this.listMessage('Error loading fields.');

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

  // Fields, staff, then animals render, with the field list re-rendered in between: once animals have
  // settled, the field list won't change again.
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

  // Two races in the app (staff-fields-main.js): the button is bound late, so an early click does
  // nothing (retry until the form shows); and the handler focuses the name input only after an async
  // districts lookup, so typing earlier lets focus jump mid-fill (wait for the focus).
  // Explicit timeouts: the config sets none for actions or toPass, so a broken flow fails with a message
  // about the modal, not a bare test timeout. 10 s covers two sequential districts calls.
  async openAddFieldModal(): Promise<void> {
    await expect(async () => {
      // A modal that opened just after the last attempt gave up covers the button, so don't click again.
      if (!(await this.addFieldForm.isVisible())) await this.openAddFieldButton.click({ timeout: 1_000 });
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
