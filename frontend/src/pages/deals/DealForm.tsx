import { zodResolver } from '@hookform/resolvers/zod';
import { addDays } from 'date-fns';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useContacts } from '../../api/contacts';
import { useSaveDeal, type Deal, type DealDetail, type DealIn, type Stage } from '../../api/deals';
import { useOrganizations } from '../../api/organizations';
import { Combobox } from '../../components/fields/Combobox';
import { Field } from '../../components/fields/Field';
import { FormDialog } from '../../components/FormDialog';
import { useToast } from '../../components/Toaster';
import { isoDate } from '../../lib/format';
import { STAGES, STAGE_ORDER, USUAL_PROBABILITY, probabilityIsLocked } from '../../lib/stages';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Keep the name under 120 characters.'),
  organization_id: z.number().nullable().refine((id): id is number => id !== null, 'Choose an organization.'),
  contact_id: z.number().nullable(),
  stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
  value: z.number({ error: 'Enter the value in whole dollars.' }).int('Use whole dollars.').min(0, "The value can't be negative."),
  probability: z
    .number({ error: 'Enter a percentage from 0 to 100.' })
    .int('Use a whole percentage.')
    .min(0, 'Enter a percentage from 0 to 100.')
    .max(100, 'Enter a percentage from 0 to 100.'),
  close_date: z.string().min(1, 'Enter the close date.'),
});
type Values = z.input<typeof schema>;
type Saved = z.output<typeof schema>;

/**
 * New or edit deal, in a dialog. Mount it only while it's open.
 *
 * Probability: changing the stage refills it with the stage's usual one. It's
 * sent to the server only if the user typed one after that, so the server keeps
 * a hand-set probability only when there is one. Won and Lost are locked.
 */
export function DealForm({
  deal, organizationId, stage, onClose, onSaved,
}: {
  deal?: Deal | DealDetail;
  organizationId?: number;
  stage?: Stage;
  onClose: () => void;
  onSaved?: (saved: DealDetail) => void;
}) {
  const toast = useToast();
  const save = useSaveDeal();
  const organizations = useOrganizations();
  const contacts = useContacts();
  const [probabilityTyped, setProbabilityTyped] = useState(false);
  const startStage = deal?.stage ?? stage ?? 'new';
  const { register, handleSubmit, control, watch, setValue, formState: { errors } } = useForm<Values, unknown, Saved>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: deal?.name ?? '',
      organization_id: deal?.organization_id ?? organizationId ?? null,
      contact_id: deal?.contact_id ?? null,
      stage: startStage,
      value: deal?.value ?? (undefined as unknown as number),
      probability: deal?.probability ?? USUAL_PROBABILITY[startStage],
      close_date: deal?.close_date ?? isoDate(addDays(new Date(), 30)),
    },
  });
  const organizationChosen = watch('organization_id');
  const stageChosen = watch('stage');
  const locked = probabilityIsLocked(stageChosen);
  // A deal keeps its main contact if they've since moved to another organization
  // (concern 8), so while the deal's own organization is chosen, they stay listed.
  const kept = (contactId: number) => deal !== undefined && contactId === deal.contact_id && organizationChosen === deal.organization_id;
  const theirContacts = (contacts.data ?? []).filter(
    (contact) => contact.organization_id === organizationChosen || kept(contact.id),
  );

  const submit = handleSubmit(async (values) => {
    const data: DealIn = {
      name: values.name,
      organization_id: values.organization_id,
      contact_id: values.contact_id,
      stage: values.stage,
      value: values.value,
      close_date: values.close_date,
    };
    if (probabilityTyped && !locked) data.probability = values.probability;
    try {
      const saved = await save.mutateAsync({ id: deal?.id, data });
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
        <input className="input" autoFocus {...register('name')} />
      </Field>
      <Field label="Organization" required error={errors.organization_id?.message}>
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
                const contactId = watch('contact_id');
                const stillThere = (contacts.data ?? []).some(
                  (c) => c.id === contactId && (c.organization_id === id || (deal?.contact_id === contactId && deal.organization_id === id)),
                );
                if (!stillThere) setValue('contact_id', null);
              }}
              placeholder="Choose an organization"
              options={(organizations.data ?? []).map((org) => ({ value: org.id, label: org.name }))}
            />
          )}
        />
        )}
      </Field>
      <Field
        label="Main contact"
        help={organizationChosen === null ? 'Choose the organization first.' : theirContacts.length === 0 ? 'This organization has no contacts yet.' : undefined}
      >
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
              options={theirContacts.map((contact) => ({ value: contact.id, label: contact.name, hint: contact.job_title ?? undefined }))}
            />
          )}
        />
        )}
      </Field>
      <Field label="Stage" required>
        <select
          {...register('stage', {
            onChange: (event) => {
              setValue('probability', USUAL_PROBABILITY[event.target.value as Stage]);
              setProbabilityTyped(false);
            },
          })}
        >
          {STAGE_ORDER.map((key) => <option key={key} value={key}>{STAGES[key].label}</option>)}
        </select>
      </Field>
      <Field label="Value (USD)" required error={errors.value?.message}>
        <input className="input mono" type="number" min={0} step={1} inputMode="numeric" {...register('value', { valueAsNumber: true })} />
      </Field>
      <Field
        label="Probability of close (%)"
        required
        error={errors.probability?.message}
        help={locked ? `Always ${USUAL_PROBABILITY[stageChosen]}% for ${STAGES[stageChosen].label}.` : undefined}
      >
        <input
          className="input mono"
          type="number"
          min={0}
          max={100}
          step={1}
          disabled={locked}
          {...register('probability', { valueAsNumber: true, onChange: () => setProbabilityTyped(true) })}
        />
      </Field>
      <Field label="Close date" required error={errors.close_date?.message}>
        <input className="input" type="date" {...register('close_date')} />
      </Field>
    </FormDialog>
  );
}
