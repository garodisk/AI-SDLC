import { zodResolver } from '@hookform/resolvers/zod';
import { addDays } from 'date-fns';
import { useState } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { z } from 'zod';
import { useContacts, type Contact } from '../../api/contacts';
import { useSaveDeal, type Deal, type DealDetail, type DealIn, type Stage } from '../../api/deals';
import { useOrganizations } from '../../api/organizations';
import { Combobox } from '../../components/fields/Combobox';
import { Field } from '../../components/fields/Field';
import { FormDialog } from '../../components/FormDialog';
import { useToast } from '../../components/Toaster';
import { isoDate } from '../../lib/format';
import { STAGES, STAGE_ORDER, USUAL_PROBABILITY, probabilityIsLocked } from '../../lib/stages';
import { contactsOfOrganization, contactStaysWithOrganization } from './dealContacts';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Keep the name under 120 characters.'),
  organization_id: z
    .number()
    .nullable()
    .refine((id): id is number => id !== null, 'Choose an organization.'),
  contact_id: z.number().nullable(),
  stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
  value: z
    .number({ error: 'Enter the value in whole dollars.' })
    .int('Use whole dollars.')
    .min(0, "The value can't be negative."),
  probability: z
    .number({ error: 'Enter a percentage from 0 to 100.' })
    .int('Use a whole percentage.')
    .min(0, 'Enter a percentage from 0 to 100.')
    .max(100, 'Enter a percentage from 0 to 100.'),
  close_date: z.string().min(1, 'Enter the close date.'),
});
type Values = z.input<typeof schema>;
type Saved = z.output<typeof schema>;

type DealControl = Control<Values, unknown, Saved>;

function valuesOfDeal(deal: Deal | DealDetail): Values {
  return {
    name: deal.name,
    organization_id: deal.organization_id,
    contact_id: deal.contact_id,
    stage: deal.stage,
    value: deal.value,
    probability: deal.probability,
    close_date: deal.close_date,
  };
}

function valuesForNewDeal(organizationId?: number, stage: Stage = 'new'): Values {
  return {
    name: '',
    organization_id: organizationId ?? null,
    contact_id: null,
    stage,
    value: undefined as unknown as number,
    probability: USUAL_PROBABILITY[stage],
    close_date: isoDate(addDays(new Date(), 30)),
  };
}

function startingValues(deal?: Deal | DealDetail, organizationId?: number, stage?: Stage): Values {
  return deal ? valuesOfDeal(deal) : valuesForNewDeal(organizationId, stage);
}

function toDealIn(values: Saved, includeProbability: boolean): DealIn {
  const data: DealIn = {
    name: values.name,
    organization_id: values.organization_id,
    contact_id: values.contact_id,
    stage: values.stage,
    value: values.value,
    close_date: values.close_date,
  };
  if (includeProbability) data.probability = values.probability;
  return data;
}

function mainContactHelp(organizationChosen: number | null, contactCount: number) {
  if (organizationChosen === null) return 'Choose the organization first.';
  if (contactCount === 0) return 'This organization has no contacts yet.';
  return undefined;
}

function lockedProbabilityHelp(stage: Stage) {
  if (!probabilityIsLocked(stage)) return undefined;
  return `Always ${USUAL_PROBABILITY[stage]}% for ${STAGES[stage].label}.`;
}

function OrganizationField({
  control,
  error,
  onChosen,
}: {
  control: DealControl;
  error?: string;
  onChosen: (organizationId: number | null) => void;
}) {
  const organizations = useOrganizations();
  return (
    <Field label="Organization" required error={error}>
      {(fieldProps) => (
        <Controller
          control={control}
          name="organization_id"
          render={({ field }) => (
            <Combobox
              {...fieldProps}
              value={field.value}
              onChange={(id) => {
                field.onChange(id);
                onChosen(id);
              }}
              placeholder="Choose an organization"
              options={(organizations.data ?? []).map((org) => ({
                value: org.id,
                label: org.name,
              }))}
            />
          )}
        />
      )}
    </Field>
  );
}

function MainContactField({
  control,
  contacts,
  organizationChosen,
}: {
  control: DealControl;
  contacts: Contact[];
  organizationChosen: number | null;
}) {
  return (
    <Field label="Main contact" help={mainContactHelp(organizationChosen, contacts.length)}>
      {(fieldProps) => (
        <Controller
          control={control}
          name="contact_id"
          render={({ field }) => (
            <Combobox
              {...fieldProps}
              value={field.value}
              onChange={field.onChange}
              placeholder="No main contact"
              noneLabel="No main contact"
              disabled={organizationChosen === null}
              options={contacts.map((contact) => ({
                value: contact.id,
                label: contact.name,
                hint: contact.job_title ?? undefined,
              }))}
            />
          )}
        />
      )}
    </Field>
  );
}

/**
 * New or edit deal, in a dialog. Mount it only while it's open.
 *
 * Probability: changing the stage refills it with the stage's usual one. It's
 * sent to the server only if the user typed one after that, so the server keeps
 * a hand-set probability only when there is one. Won and Lost are locked.
 */
export function DealForm({
  deal,
  organizationId,
  stage,
  onClose,
  onSaved,
}: {
  deal?: Deal | DealDetail;
  organizationId?: number;
  stage?: Stage;
  onClose: () => void;
  onSaved?: (saved: DealDetail) => void;
}) {
  const toast = useToast();
  const save = useSaveDeal();
  const contacts = useContacts();
  const [probabilityTyped, setProbabilityTyped] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<Values, unknown, Saved>({
    resolver: zodResolver(schema),
    defaultValues: startingValues(deal, organizationId, stage),
  });
  const organizationChosen = useWatch({ control, name: 'organization_id' });
  const stageChosen = useWatch({ control, name: 'stage' });
  const locked = probabilityIsLocked(stageChosen);
  const theirContacts = contactsOfOrganization(contacts.data ?? [], organizationChosen, deal);

  const clearContactWhoDoesNotFit = (chosenOrganizationId: number | null) => {
    const stays = contactStaysWithOrganization(
      contacts.data ?? [],
      chosenOrganizationId,
      getValues('contact_id'),
      deal,
    );
    if (!stays) setValue('contact_id', null);
  };

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({
        id: deal?.id,
        data: toDealIn(values, probabilityTyped && !locked),
      });
      toast({ title: 'Deal saved' });
      onSaved?.(saved);
      onClose();
    } catch {
      // The dialog shows the server's message from `save.error`.
    }
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={deal ? 'Edit deal' : 'New deal'}
      onSubmit={submit}
      saving={save.isPending}
      error={save.error?.message}
    >
      <Field label="Name" required full error={errors.name?.message}>
        <input className="input" {...register('name')} />
      </Field>
      <OrganizationField
        control={control}
        error={errors.organization_id?.message}
        onChosen={clearContactWhoDoesNotFit}
      />
      <MainContactField
        control={control}
        contacts={theirContacts}
        organizationChosen={organizationChosen}
      />
      <Field label="Stage" required>
        <select
          {...register('stage', {
            onChange: (event) => {
              setValue('probability', USUAL_PROBABILITY[event.target.value as Stage]);
              setProbabilityTyped(false);
            },
          })}
        >
          {STAGE_ORDER.map((key) => (
            <option key={key} value={key}>
              {STAGES[key].label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Value (USD)" required error={errors.value?.message}>
        <input
          className="input mono"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          {...register('value', { valueAsNumber: true })}
        />
      </Field>
      <Field
        label="Probability of close (%)"
        required
        error={errors.probability?.message}
        help={lockedProbabilityHelp(stageChosen)}
      >
        <input
          className="input mono"
          type="number"
          min={0}
          max={100}
          step={1}
          disabled={locked}
          {...register('probability', {
            valueAsNumber: true,
            onChange: () => setProbabilityTyped(true),
          })}
        />
      </Field>
      <Field label="Close date" required error={errors.close_date?.message}>
        <input className="input" type="date" {...register('close_date')} />
      </Field>
    </FormDialog>
  );
}
