import type { Locator } from '@playwright/test';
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
  readonly fieldsStats: Locator = this.page.locator('#fieldsStats');
  readonly openAddFieldButton: Locator = this.page.locator('#openAddFieldModal');
  readonly addFieldForm: Locator = this.page.locator('#addFieldForm');
  readonly nameInput: Locator = this.addFieldForm.getByLabel('Field Name', { exact: true });
  readonly areaInput: Locator = this.addFieldForm.getByLabel('Area (ha)', { exact: true });
  readonly submitAddFieldButton: Locator = this.addFieldForm.getByRole('button', { name: 'Add Field' });
  readonly emptyState: Locator = this.listMessage('No fields found.');

  async addField(field: NewField): Promise<void> {
    await this.openAddFieldButton.click();
    await this.nameInput.fill(field.name);
    await this.areaInput.fill(String(field.area));
    await this.submitAddFieldButton.click();
  }

  fieldRow(name: string): Locator {
    return this.fieldsList.locator('li').filter({ hasText: name });
  }

  listMessage(text: string): Locator {
    return this.fieldsList.locator('li').filter({ hasText: text });
  }
}
