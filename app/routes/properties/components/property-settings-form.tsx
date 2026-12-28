import { Form } from "react-router";
import { Button, Card, Field, Input, Select } from "../../../components/ui";

interface PropertySettingsValues {
  timezone: string;
  gracePeriodDays: number;
  autoSuspendAccess: boolean;
  invoiceGenerationDay: number;
  defaultDueDay: number;
  billingAnchorDay: number;
  invoiceGenerationOffsetDays: number;
  defaultDueOffsetDays: number;
  prorataMethod: string;
  shortStayPricingMode: string;
  minimumChargeDays: number;
  shortStayMarkupPercent: string;
  shortStayMaxDays: number;
  roundingMode: string;
  lateFeeType: string;
  lateFeeValue: string;
}

interface PropertySettingsFormProps {
  values: PropertySettingsValues;
  busy?: boolean;
  embedded?: boolean;
  intent?: string;
}

export function PropertySettingsForm({
  values,
  busy = false,
  embedded = false,
  intent = "update-settings",
}: PropertySettingsFormProps) {
  return (
    <Form method="post" className="space-y-6">
      {!embedded && <input type="hidden" name="intent" value={intent} />}
      <Card className="space-y-4">
        <h3 className="font-bold text-brand">General & Access Control</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Timezone">
            <Input name="timezone" defaultValue={values.timezone} required />
          </Field>
          <Field label="Auto Suspend Access">
            <Select
              name="autoSuspendAccess"
              defaultValue={values.autoSuspendAccess ? "true" : "false"}
            >
              <option value="false">Nonaktif (false)</option>
              <option value="true">Aktif (true)</option>
            </Select>
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <h3 className="font-bold text-brand">Billing Settings</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Billing Anchor Day (1-28)">
            <Input
              type="number"
              min={1}
              max={28}
              name="billingAnchorDay"
              defaultValue={values.billingAnchorDay}
            />
          </Field>
          <Field label="Invoice Generation Offset (H-n)">
            <Input
              type="number"
              min={0}
              max={30}
              name="invoiceGenerationOffsetDays"
              defaultValue={values.invoiceGenerationOffsetDays}
            />
          </Field>
          <Field label="Default Due Offset Days">
            <Input
              type="number"
              min={-15}
              max={30}
              name="defaultDueOffsetDays"
              defaultValue={values.defaultDueOffsetDays}
            />
          </Field>
          <Field label="Invoice Generation Day (Legacy)">
            <Input
              type="number"
              min={1}
              max={31}
              name="invoiceGenerationDay"
              defaultValue={values.invoiceGenerationDay}
            />
          </Field>
          <Field label="Default Due Day (Legacy)">
            <Input
              type="number"
              min={1}
              max={31}
              name="defaultDueDay"
              defaultValue={values.defaultDueDay}
            />
          </Field>
          <Field label="Grace Period Days">
            <Input
              type="number"
              min={0}
              max={90}
              name="gracePeriodDays"
              defaultValue={values.gracePeriodDays}
            />
          </Field>
        </div>
      </Card>

      <Card className="space-y-4">
        <h3 className="font-bold text-brand">Prorata, Short Stay & Penalty</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Prorata Method">
            <Select name="prorataMethod" defaultValue={values.prorataMethod}>
              <option value="actual_calendar_days">actual_calendar_days</option>
              <option value="fixed_30_days">fixed_30_days</option>
            </Select>
          </Field>
          <Field label="Short Stay Pricing Mode">
            <Select name="shortStayPricingMode" defaultValue={values.shortStayPricingMode}>
              <option value="combined">combined</option>
              <option value="markup">markup</option>
              <option value="minimum_days">minimum_days</option>
              <option value="none">none</option>
            </Select>
          </Field>
          <Field label="Minimum Charge Days">
            <Input
              type="number"
              min={1}
              max={365}
              name="minimumChargeDays"
              defaultValue={values.minimumChargeDays}
            />
          </Field>
          <Field label="Short Stay Markup Percent">
            <Input
              name="shortStayMarkupPercent"
              defaultValue={values.shortStayMarkupPercent}
            />
          </Field>
          <Field label="Short Stay Max Days">
            <Input
              type="number"
              min={1}
              max={60}
              name="shortStayMaxDays"
              defaultValue={values.shortStayMaxDays}
            />
          </Field>
          <Field label="Rounding Mode">
            <Select name="roundingMode" defaultValue={values.roundingMode}>
              <option value="HALF_UP">HALF_UP</option>
              <option value="HALF_EVEN">HALF_EVEN</option>
              <option value="FLOOR">FLOOR</option>
              <option value="CEIL">CEIL</option>
            </Select>
          </Field>
          <Field label="Late Fee Type">
            <Select name="lateFeeType" defaultValue={values.lateFeeType}>
              <option value="fixed">fixed</option>
              <option value="percent">percent</option>
            </Select>
          </Field>
          <Field label="Late Fee Value">
            <Input name="lateFeeValue" defaultValue={values.lateFeeValue} />
          </Field>
        </div>
        {!embedded && (
          <Button type="submit" loading={busy}>
            Simpan Pengaturan
          </Button>
        )}
      </Card>
    </Form>
  );
}