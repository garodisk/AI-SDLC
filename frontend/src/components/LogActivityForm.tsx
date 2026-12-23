import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useEditActivity, useLogActivity, type Activity, type LoggedType } from '../api/activities';
import { isoDateTimeLocal } from '../lib/format';
import { ACTIVITY_TYPES } from '../lib/stages';
import { ACTIVITY_ICONS } from './ActivityIcon';
import { Field } from './fields/Field';
import { FormDialog } from './FormDialog';
import { useToast } from './Toaster';

const LOGGED: LoggedType[] = ['note', 'call', 'email'];

const schema = z.object({
  type: z.enum(['note', 'call', 'email']),
  description: z.string().trim().min(1, 'Describe what happened.').max(2000, 'Keep it under 2,000 characters.'),
  occurred_at: z.string().min(1, 'Enter when it happened.'),
  follow_up_date: z.string(),
});
type Values = z.infer<typeof schema>;

function TypeChoice({ value, onChange }: { value: LoggedType; onChange: (type: LoggedType) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Type">
      {LOGGED.map((type) => {
        const Icon = ACTIVITY_ICONS[type];
        return (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={value === type}
            onClick={() => onChange(type)}
          >
            <Icon size={14} aria-hidden="true" /> {ACTIVITY_TYPES[type].label}
          </button>
        );
      })}
    </div>
  );
}

/** "Log activity" above a contact's or deal's timeline. */
export function LogActivityForm({ contactId, dealId }: { contactId?: number; dealId?: number }) {
  const toast = useToast();
  const log = useLogActivity();
  const empty = (): Values => ({ type: 'note', description: '', occurred_at: isoDateTimeLocal(new Date()), follow_up_date: '' });
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: empty(),
  });

  const submit = handleSubmit(async (values) => {
    try {
      await log.mutateAsync({
        type: values.type,
        description: values.description,
        occurred_at: values.occurred_at,
        follow_up_date: values.follow_up_date || null,
        contact_id: contactId ?? null,
        deal_id: dealId ?? null,
      });
      reset(empty());
      toast({ title: `${ACTIVITY_TYPES[values.type].label} logged` });
    } catch (problem) {
      toast({ title: (problem as Error).message, tone: 'error' });
    }
  });

  return (
    <form className="log-form" onSubmit={submit} noValidate aria-label="Log activity">
      <Controller control={control} name="type" render={({ field }) => <TypeChoice value={field.value} onChange={field.onChange} />} />
      <Field label="Description" required error={errors.description?.message}>
        <textarea {...register('description')} placeholder="What happened, or what's planned" />
      </Field>
      <div className="log-row">
        <Field label="When" required error={errors.occurred_at?.message}>
          <input className="input" type="datetime-local" {...register('occurred_at')} />
        </Field>
        <Field label="Follow-up date">
          <input className="input" type="date" {...register('follow_up_date')} />
        </Field>
        <button type="submit" className="btn btn-primary" disabled={log.isPending}>Log</button>
      </div>
    </form>
  );
}

/** Editing a logged activity, from the timeline's "⋯" menu. */
export function EditActivityDialog({ activity, onClose }: { activity: Activity | null; onClose: () => void }) {
  const toast = useToast();
  const edit = useEditActivity();
  const { register, handleSubmit, control, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    values: activity
      ? {
          type: activity.type === 'stage_change' ? 'note' : activity.type,
          description: activity.description,
          occurred_at: activity.occurred_at.slice(0, 16),
          follow_up_date: activity.follow_up_date ?? '',
        }
      : undefined,
  });

  const submit = handleSubmit(async (values) => {
    if (!activity) return;
    await edit.mutateAsync({
      id: activity.id,
      data: { ...values, follow_up_date: values.follow_up_date || null },
    });
    toast({ title: 'Activity saved' });
    onClose();
  });

  return (
    <FormDialog
      open={!!activity}
      onOpenChange={(open) => !open && onClose()}
      title="Edit activity"
      onSubmit={submit}
      saving={edit.isPending}
      error={edit.error?.message}
    >
      <div className="field full">
        <span className="label">Type</span>
        <Controller control={control} name="type" render={({ field }) => <TypeChoice value={field.value} onChange={field.onChange} />} />
      </div>
      <Field label="Description" required full error={errors.description?.message}>
        <textarea {...register('description')} />
      </Field>
      <Field label="When" required error={errors.occurred_at?.message}>
        <input className="input" type="datetime-local" {...register('occurred_at')} />
      </Field>
      <Field label="Follow-up date">
        <input className="input" type="date" {...register('follow_up_date')} />
      </Field>
    </FormDialog>
  );
}
