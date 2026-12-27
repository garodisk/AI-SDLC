import { zodResolver } from '@hookform/resolvers/zod';
import { CircleExclamationPoint } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '../../components/fields/Field';
import { signIn } from '../../lib/session';
import './sign-in.css';

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.'),
});
type Values = z.infer<typeof schema>;

/** Shows in place of every page when nobody is signed in, at whatever address was asked for. */
export function SignInPage() {
  const titleId = useId();
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(async ({ email, password }) => {
    setFailure(null);
    try {
      await signIn(email, password);
    } catch (error) {
      setFailure((error as Error).message); // `signIn` fails with a message made to be shown
      setFocus('password');
    }
  });

  return (
    <main className="sign-in">
      <form className="sign-in-panel" aria-labelledby={titleId} onSubmit={submit} noValidate>
        <div className="sign-in-brand">
          <span className="sign-in-mark" aria-hidden="true">
            A
          </span>
          Accountable
        </div>
        <h1 id={titleId}>Sign in</h1>
        <Field label="Email" error={errors.email?.message}>
          <input className="input" type="email" autoComplete="username" {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            {...register('password')}
          />
        </Field>
        <button type="submit" className="btn btn-primary sign-in-submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
        {failure && (
          <p className="form-error" role="alert">
            <CircleExclamationPoint size={16} aria-hidden="true" /> {failure}
          </p>
        )}
        <p className="muted">
          There's no sign-up. Ask whoever runs Accountable for your team to add you.
        </p>
      </form>
    </main>
  );
}
