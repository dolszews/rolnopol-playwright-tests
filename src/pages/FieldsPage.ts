import { expect, type Locator } from '@playwright/test';
import type { NewField } from '../api/models';
import { UI_ROUTES } from '../config/routes';
import { BasePage } from './BasePage';

/**
 * Staff & fields page. It has no data-testid attributes, so this object falls back to
 * labels/roles where possible and to element ids otherwise; keep those ids here only.
 */
export class FieldsPage extends BasePage {
  protected readonly path = UI_ROUTES.fields;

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

  /** Opens the page and waits until its init sequence has finished rendering. */
  override async goto(): Promise<void> {
    await super.goto();
    await this.waitUntilLoaded();
  }

  /**
   * The page renders fields, then staff, then animals, and re-renders the field list
   * in between. A settled animals list means the field list will not change again.
   */
  async waitUntilLoaded(): Promise<void> {
    await expect(this.animalsList.locator('li').filter({ hasNotText: 'Loading...' }).first()).toBeVisible();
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
   */
  async openAddFieldModal(): Promise<void> {
    await expect(async () => {
      await this.openAddFieldButton.click();
      await expect(this.addFieldForm).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await expect(this.nameInput).toBeFocused();
  }

  fieldRow(name: string): Locator {
    return this.fieldRows.filter({ hasText: name });
  }

  listMessage(text: string): Locator {
    return this.fieldRows.filter({ hasText: text });
  }
}
