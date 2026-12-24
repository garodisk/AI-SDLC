import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  useSaveContact,
  type Contact,
  type ContactDetail,
  type ContactIn,
  type Status,
} from '../../api/contacts';
import { useOrganizations } from '../../api/organizations';
import { Combobox } from '../../components/fields/Combobox';
import { Field } from '../../components/fields/Field';
import { FormDialog } from '../../components/FormDialog';
import { useToast } from '../../components/Toaster';
import { STATUSES, STATUS_ORDER } from '../../lib/stages';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Keep the name under 120 characters.'),
  email: z.union([z.literal(''), z.email('Enter an email address like name@company.com.')]),
  phone: z.string().trim().max(60, 'That phone number is too long.'),
  job_title: z.string().trim().max(120, 'Keep the job title under 120 characters.'),
  organization_id: z.number().nullable(),
  status: z.enum(['lead', 'qualified', 'customer']),
});
type Values = z.infer<typeof schema>;

function startingValues(contact?: Contact | ContactDetail, organizationId?: number): Values {
  return {
    name: contact?.name ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    job_title: contact?.job_title ?? '',
    organization_id: contact ? (contact.organization_id ?? null) : (organizationId ?? null),
    status: (contact?.status ?? 'lead') as Status,
  };
}

/** The form keeps empty text as '', the API wants it as null. */
function toContactIn(values: Values): ContactIn {
  return {
    ...values,
    email: values.email || null,
    phone: values.phone || null,
    job_title: values.job_title || null,
  };
}

/** New or edit contact, in a dialog. Mount it only while it's open. */
export function ContactForm({
  contact,
  organizationId,
  onClose,
  onSaved,
}: {
  contact?: Contact | ContactDetail;
  organizationId?: number;
  onClose: () => void;
  onSaved?: (saved: ContactDetail) => void;
}) {
  const toast = useToast();
  const save = useSaveContact();
  const organizations = useOrganizations();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: startingValues(contact, organizationId),
  });

  const submit = handleSubmit(async (values) => {
    let saved;
    try {
      saved = await save.mutateAsync({ id: contact?.id, data: toContactIn(values) });
    } catch {
      return; // The dialog shows the server's message from `save.error`.
    }
    toast({ title: 'Contact saved' });
    onSaved?.(saved);
    onClose();
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={contact ? 'Edit contact' : 'New contact'}
      onSubmit={submit}
      saving={save.isPending}
      error={save.error?.message}
    >
      <Field label="Name" required full error={errors.name?.message}>
        <input className="input" {...register('name')} />
      </Field>
      <Field label="Email" error={errors.email?.message}>
        <input className="input" type="email" {...register('email')} />
      </Field>
      <Field label="Phone" error={errors.phone?.message}>
        <input className="input" type="tel" {...register('phone')} />
      </Field>
      <Field label="Job title" error={errors.job_title?.message}>
        <input className="input" {...register('job_title')} />
      </Field>
      <Field label="Status" required>
        <select {...register('status')}>
          {STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {STATUSES[status].label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Organization" full>
        {(fieldProps) => (
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <Combobox
                {...fieldProps}
                value={field.value}
                onChange={field.onChange}
                placeholder="No organization"
                noneLabel="No organization"
                options={(organizations.data ?? []).map((org) => ({
                  value: org.id,
                  label: org.name,
                }))}
              />
            )}
          />
        )}
      </Field>
    </FormDialog>
  );
}
