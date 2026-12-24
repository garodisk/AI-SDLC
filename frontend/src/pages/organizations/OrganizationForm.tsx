import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  INDUSTRIES,
  useSaveOrganization,
  type Organization,
  type OrganizationDetail,
} from '../../api/organizations';
import { Field } from '../../components/fields/Field';
import { FormDialog } from '../../components/FormDialog';
import { useToast } from '../../components/Toaster';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(120, 'Keep the name under 120 characters.'),
  website: z.string().trim().max(300, 'That website is too long.'),
  industry: z.string(),
  notes: z.string().max(5000, 'Keep the notes under 5,000 characters.'),
});
type Values = z.infer<typeof schema>;

/** New or edit organization, in a dialog. Mount it only while it's open. */
export function OrganizationForm({
  organization,
  onClose,
  onSaved,
}: {
  organization?: Organization | OrganizationDetail;
  onClose: () => void;
  onSaved?: (saved: OrganizationDetail) => void;
}) {
  const toast = useToast();
  const save = useSaveOrganization();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: organization?.name ?? '',
      website: organization?.website ?? '',
      industry: organization?.industry ?? '',
      notes: organization?.notes ?? '',
    },
  });

  const submit = handleSubmit(async (values) => {
    let saved;
    try {
      saved = await save.mutateAsync({
        id: organization?.id,
        data: {
          name: values.name,
          website: values.website || null,
          industry: (values.industry || null) as OrganizationDetail['industry'],
          notes: values.notes || null,
        },
      });
    } catch {
      return; // The dialog shows the server's message from `save.error`.
    }
    toast({ title: 'Organization saved' });
    onSaved?.(saved);
    onClose();
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={organization ? 'Edit organization' : 'New organization'}
      onSubmit={submit}
      saving={save.isPending}
      error={save.error?.message}
    >
      <Field label="Name" required full error={errors.name?.message}>
        <input className="input" {...register('name')} />
      </Field>
      <Field label="Website" error={errors.website?.message}>
        <input className="input" placeholder="example.com" {...register('website')} />
      </Field>
      <Field label="Industry">
        <select {...register('industry')}>
          <option value="">Not set</option>
          {INDUSTRIES.map((industry) => (
            <option key={industry} value={industry}>
              {industry}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Notes" full error={errors.notes?.message}>
        <textarea {...register('notes')} />
      </Field>
    </FormDialog>
  );
}
