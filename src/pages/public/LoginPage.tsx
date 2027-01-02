import { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { STUDIO_IMAGES } from '../../lib/images';
import { SafeImage } from '../../components/ui/SafeImage';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Please enter your password'),
});

const resetSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

const newPasswordSchema = z
  .object({
    password: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type LoginValues = z.infer<typeof loginSchema>;
type ResetValues = z.infer<typeof resetSchema>;
type NewPasswordValues = z.infer<typeof newPasswordSchema>;

export function LoginPage() {
  const {
    settings,
    user,
    authLoading,
    passwordRecovery,
    loginAsync,
    requestPasswordResetAsync,
    completePasswordResetAsync,
  } = useData();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const [mode, setMode] = useState<'login' | 'forgot' | 'recovery'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  });

  const newPasswordForm = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  // Switch into recovery form when user arrives via Supabase password reset link.
  useEffect(() => {
    if (passwordRecovery) {
      setMode('recovery');
      setAuthError(null);
      setResetMessage(null);
    }
  }, [passwordRecovery]);

  // Redirect already signed-in users directly to their role workspace (unless resetting password).
  useEffect(() => {
    if (!authLoading && user && !passwordRecovery && mode !== 'recovery') {
      navigate(user.role === 'admin' ? '/admin' : '/student', { replace: true });
    }
  }, [authLoading, user, passwordRecovery, mode, navigate]);

  const resolveDestination = (role: 'admin' | 'student') => {
    if (role === 'admin') {
      return fromPath && fromPath.startsWith('/admin') ? fromPath : '/admin';
    }
    return fromPath && fromPath.startsWith('/student') ? fromPath : '/student';
  };

  const onLoginSubmit = async (values: LoginValues) => {
    setAuthError(null);
    setResetMessage(null);
    const result = await loginAsync(values.email, values.password);
    if (!result.ok || !result.user) {
      setAuthError(result.error ?? 'Unable to sign in. Please check your credentials.');
      return;
    }
    navigate(resolveDestination(result.user.role), { replace: true });
  };

  const onResetSubmit = async (values: ResetValues) => {
    setAuthError(null);
    setResetMessage(null);
    const result = await requestPasswordResetAsync(values.email);
    if (!result.ok) {
      setAuthError(result.error ?? 'Unable to process password reset request.');
      return;
    }
    setResetMessage(
      result.message ?? 'If an active account matches that email, reset instructions have been sent.'
    );
  };

  const onNewPasswordSubmit = async (values: NewPasswordValues) => {
    setAuthError(null);
    setResetMessage(null);
    const result = await completePasswordResetAsync(values.password);
    if (!result.ok) {
      setAuthError(result.error ?? 'Unable to update your password. Please try again.');
      return;
    }
    newPasswordForm.reset();
    setMode('login');
    setResetMessage('Your password has been updated. Please sign in with your new password.');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] grid grid-cols-1 lg:grid-cols-12">
      {/* Left studio imagery panel */}
      <div className="relative hidden lg:block lg:col-span-6 overflow-hidden border-r border-[#E3DDD0]">
        <SafeImage
          src={STUDIO_IMAGES.heroStudio}
          alt="Calm sunlit yoga practice space with cork mats and greenery"
          fallbackTitle={settings.brandName}
          loading="eager"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#102419]/85 via-[#102419]/25 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 text-[#FDFCF9]">
          <p className="font-serif text-3xl font-medium leading-tight">{settings.brandName}</p>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-[#E3EAE3]">
            Private studio management for {settings.founderName} and dedicated progress access for
            enrolled students.
          </p>
        </div>
      </div>

      {/* Right auth form panel */}
      <div className="lg:col-span-6 flex flex-col justify-center px-4 py-10 sm:px-12 sm:py-12 lg:px-16">
        <div className="mx-auto w-full max-w-md space-y-7">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#526056] hover:text-[#163324] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {settings.brandName}
            </Link>
            <h1 className="mt-6 font-serif text-3xl font-medium text-[#163324]">
              {mode === 'login'
                ? 'Studio & Student Sign In'
                : mode === 'recovery'
                ? 'Set New Password'
                : 'Reset Your Password'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5D6B61]">
              {mode === 'login'
                ? 'Authorized administrator and enrolled student access only. Accounts are provisioned exclusively by the studio administrator.'
                : mode === 'recovery'
                ? 'Choose a strong new password of at least 8 characters for your Babita Fitness account.'
                : 'Enter the email address associated with your Babita Fitness account to receive password recovery instructions.'}
            </p>
          </div>

          <Card padding="lg">
            {mode === 'login' ? (
              <form
                onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                className="space-y-4"
                noValidate
              >
                {authError && (
                  <div
                    role="alert"
                    className="rounded-sm border border-[#E2C5C2] bg-[#FCF7F6] px-3.5 py-2.5 text-xs text-[#8F2D27]"
                  >
                    {authError}
                  </div>
                )}

                {resetMessage && (
                  <div
                    role="status"
                    className="rounded-sm border border-[#C6DBC8] bg-[#F2F7F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#1F5135]"
                  >
                    {resetMessage}
                  </div>
                )}

                <Input
                  label="Email address"
                  type="email"
                  required
                  placeholder="Enter your email address"
                  autoComplete="email"
                  error={loginForm.formState.errors.email?.message}
                  {...loginForm.register('email')}
                />

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-medium text-[#3A473E]"
                    >
                      Password <span className="text-[#8F2D27]">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setResetMessage(null);
                        resetForm.setValue('email', loginForm.getValues('email'));
                        setMode('forgot');
                      }}
                      className="text-xs font-medium text-[#1B3B2B] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className={`w-full rounded-sm border bg-[#FDFCF9] px-3.5 py-2.5 pr-10 text-sm text-[#1C261F] placeholder:text-[#8A948D] transition-colors focus:outline-none ${
                        loginForm.formState.errors.password
                          ? 'border-[#B6534C] focus:border-[#8F2D27]'
                          : 'border-[#D8D0C0] focus:border-[#1B3B2B]'
                      }`}
                      {...loginForm.register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-sm text-[#5D6B61] hover:bg-[#EFEAE0] hover:text-[#163324] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {loginForm.formState.errors.password?.message && (
                    <p className="text-xs text-[#8F2D27]">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  loading={loginForm.formState.isSubmitting}
                >
                  Sign In
                </Button>
              </form>
            ) : mode === 'recovery' ? (
              <form
                onSubmit={newPasswordForm.handleSubmit(onNewPasswordSubmit)}
                className="space-y-4"
                noValidate
              >
                {authError && (
                  <div
                    role="alert"
                    className="rounded-sm border border-[#E2C5C2] bg-[#FCF7F6] px-3.5 py-2.5 text-xs text-[#8F2D27]"
                  >
                    {authError}
                  </div>
                )}

                <Input
                  label="New password"
                  type="password"
                  required
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  error={newPasswordForm.formState.errors.password?.message}
                  {...newPasswordForm.register('password')}
                />

                <Input
                  label="Confirm new password"
                  type="password"
                  required
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  error={newPasswordForm.formState.errors.confirmPassword?.message}
                  {...newPasswordForm.register('confirmPassword')}
                />

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  loading={newPasswordForm.formState.isSubmitting}
                >
                  Update Password
                </Button>
              </form>
            ) : (
              <form
                onSubmit={resetForm.handleSubmit(onResetSubmit)}
                className="space-y-4"
                noValidate
              >
                {authError && (
                  <div
                    role="alert"
                    className="rounded-sm border border-[#E2C5C2] bg-[#FCF7F6] px-3.5 py-2.5 text-xs text-[#8F2D27]"
                  >
                    {authError}
                  </div>
                )}

                {resetMessage && (
                  <div
                    role="status"
                    className="rounded-sm border border-[#C6DBC8] bg-[#F2F7F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#1F5135]"
                  >
                    {resetMessage}
                  </div>
                )}

                <Input
                  label="Registered email address"
                  type="email"
                  required
                  placeholder="Enter your email address"
                  autoComplete="email"
                  error={resetForm.formState.errors.email?.message}
                  {...resetForm.register('email')}
                />

                <Button
                  type="submit"
                  className="w-full"
                  size="lg"
                  loading={resetForm.formState.isSubmitting}
                >
                  Send Reset Instructions
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setResetMessage(null);
                    setMode('login');
                  }}
                  className="w-full pt-1 text-center text-xs font-medium text-[#526056] hover:text-[#163324] cursor-pointer"
                >
                  Return to Sign In
                </button>
              </form>
            )}
          </Card>

          <p className="text-xs text-[#7C8980]">
            Interested in joining classes?{' '}
            <Link to="/apply" className="text-[#1B3B2B] underline underline-offset-4">
              Submit an admission inquiry
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
