import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2 } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { inquiriesService } from '../../lib/supabase/services';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { useToast } from '../../components/ui/Toast';

const phoneRegex = /^[+]?[\d\s()-]{8,18}$/;

const validatePhoneDigits = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15 && phoneRegex.test(value);
};

const applicationSchema = z.object({
  full_name: z.string().trim().min(2, 'Please enter your full name'),
  age: z
    .string()
    .trim()
    .min(1, 'Please enter your age')
    .refine((val) => {
      const n = Number(val);
      return Number.isInteger(n) && n >= 5 && n <= 120;
    }, 'Please enter a valid age between 5 and 120'),
  gender: z.string().trim().optional(),
  phone_number: z
    .string()
    .trim()
    .min(1, 'Please enter your phone number')
    .refine(validatePhoneDigits, 'Please enter a valid phone number (10–15 digits)'),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      'Please enter a valid email address or leave this field blank'
    ),
  emergency_contact_name: z
    .string()
    .trim()
    .min(2, 'Please enter an emergency contact name'),
  emergency_contact_phone: z
    .string()
    .trim()
    .min(1, 'Please enter an emergency contact phone number')
    .refine(validatePhoneDigits, 'Please enter a valid emergency contact number (10–15 digits)'),
  preferred_class_type: z.enum(['Personal Yoga', 'Group Yoga'], {
    error: 'Please select Personal Yoga or Group Yoga',
  }),
  preferred_class_timing: z
    .string()
    .trim()
    .min(2, 'Please choose or describe your preferred class timing'),
  previous_experience: z
    .string()
    .trim()
    .min(2, 'Please share your previous yoga experience'),
  wellness_goals: z.string().trim().optional(),
  additional_information: z.string().trim().optional(),
});

type ApplicationFormValues = z.infer<typeof applicationSchema>;

export function ApplyPage() {
  const { settings, isLiveAuth, submitInquiry } = useData();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlightRef = useRef(false);

  const preselected = searchParams.get('program') ?? '';
  const initialClassType: 'Personal Yoga' | 'Group Yoga' = preselected.includes('personal')
    ? 'Personal Yoga'
    : 'Group Yoga';

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationSchema),
    defaultValues: {
      full_name: '',
      age: '',
      gender: '',
      phone_number: '',
      email: '',
      emergency_contact_name: '',
      emergency_contact_phone: '',
      preferred_class_type: initialClassType,
      preferred_class_timing: '',
      previous_experience: '',
      wellness_goals: '',
      additional_information: '',
    },
  });

  const selectedClassType = watch('preferred_class_type');

  const onSubmit = async (values: ApplicationFormValues) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      // Brief pause gives clear visual loading feedback and prevents accidental rapid re-clicks
      await new Promise((resolve) => window.setTimeout(resolve, 350));

      const payload = {
        full_name: values.full_name,
        age: Number(values.age),
        gender: values.gender || undefined,
        phone_number: values.phone_number,
        email: values.email || undefined,
        emergency_contact_name: values.emergency_contact_name,
        emergency_contact_phone: values.emergency_contact_phone,
        preferred_class_type: values.preferred_class_type,
        preferred_class_timing: values.preferred_class_timing,
        previous_experience: values.previous_experience,
        wellness_goals: values.wellness_goals || undefined,
        additional_information: values.additional_information || undefined,
      };

      if (isLiveAuth) {
        const dbRes = await inquiriesService.submit({
          full_name: payload.full_name.trim(),
          age: payload.age,
          gender: payload.gender ?? null,
          phone_number: payload.phone_number.trim(),
          email: payload.email ?? null,
          emergency_contact_name: payload.emergency_contact_name.trim(),
          emergency_contact_phone: payload.emergency_contact_phone.trim(),
          preferred_class_type: payload.preferred_class_type,
          preferred_class_timing: payload.preferred_class_timing.trim(),
          previous_experience: payload.previous_experience.trim(),
          wellness_goals: payload.wellness_goals ?? null,
          additional_information: payload.additional_information ?? null,
        });
        if (dbRes.error) {
          setSubmitError(dbRes.error);
          notify('Could not submit application', dbRes.error, 'error');
          return;
        }
      }

      const result = submitInquiry(payload);

      if (!result.ok) {
        setSubmitError(result.error ?? 'Could not submit your application.');
        notify('Duplicate application detected', result.error, 'info');
        return;
      }

      setSubmitted(true);
      notify(
        'Application submitted',
        'We have received your application and will contact you shortly.'
      );
      reset({
        full_name: '',
        age: '',
        gender: '',
        phone_number: '',
        email: '',
        emergency_contact_name: '',
        emergency_contact_phone: '',
        preferred_class_type: initialClassType,
        preferred_class_timing: '',
        previous_experience: '',
        wellness_goals: '',
        additional_information: '',
      });
    } finally {
      setSubmitting(false);
      inFlightRef.current = false;
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-10 lg:py-20">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-6">
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Admission Application</p>
          <h1 className="font-serif text-4xl font-medium leading-tight text-[#163324]">
            Apply for Yoga Classes
          </h1>
          <p className="text-[15px] leading-relaxed text-[#4F5D53]">
            Visitors cannot register student accounts directly. Submit your application below and{' '}
            {settings.founderName} will review it personally before creating your private student
            account.
          </p>

          <div className="border-t border-[#E3DDD0] pt-6 space-y-5 text-sm text-[#455349]">
            <div>
              <p className="font-medium text-[#163324]">1. Submit your application</p>
              <p className="mt-1 text-xs leading-relaxed text-[#5D6B61]">
                Share your basic details, emergency contact, preferred class type, timing, and yoga
                background.
              </p>
            </div>
            <div>
              <p className="font-medium text-[#163324]">2. Personal review</p>
              <p className="mt-1 text-xs leading-relaxed text-[#5D6B61]">
                {settings.founderName} reviews each application and reaches out to discuss schedule
                and suitability.
              </p>
            </div>
            <div>
              <p className="font-medium text-[#163324]">3. Account activation after acceptance</p>
              <p className="mt-1 text-xs leading-relaxed text-[#5D6B61]">
                Once accepted, the studio administrator creates your private Student Portal login.
              </p>
            </div>
          </div>

          <p className="border-t border-[#E3DDD0] pt-5 text-xs leading-relaxed text-[#6B776E]">
            Your information is visible only to the studio administrator and is never displayed
            publicly or shared with other applicants.
          </p>
        </div>

        <div className="lg:col-span-8">
          {submitted ? (
            <Card padding="lg" tone="sage" className="space-y-5">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-sm bg-[#1B3B2B] text-[#FDFCF9]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <h2 className="font-serif text-2xl font-medium text-[#163324]">
                Application Submitted
              </h2>
              <p className="text-[15px] leading-relaxed text-[#2F3E34]">
                Thank you for your interest in Babita Fitness. Your application has been submitted
                successfully. We will contact you shortly.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Button variant="primary" onClick={() => setSubmitted(false)}>
                  Submit Another Application
                </Button>
                <Link
                  to="/programs"
                  className="inline-flex items-center justify-center rounded-sm border border-[#B9C8B9] px-5 py-2.5 text-sm font-medium text-[#1B3B2B] hover:bg-[#FDFCF9] transition-colors"
                >
                  Explore Yoga Classes
                </Link>
              </div>
            </Card>
          ) : (
            <Card padding="lg">
              <h2 className="font-serif text-2xl font-medium text-[#163324]">
                Yoga Class Application Form
              </h2>
              <p className="mt-1 text-sm text-[#5D6B61]">
                Fields marked with <span className="text-[#8F2D27]">*</span> are required.
                Optional fields may be left blank.
              </p>

              <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-6" noValidate>
                {submitError && (
                  <div
                    role="alert"
                    className="rounded-sm border border-[#E2C5C2] bg-[#FCF7F6] px-4 py-3 text-sm text-[#8F2D27]"
                  >
                    {submitError}
                  </div>
                )}

                {/* Section 1: Personal Details */}
                <fieldset className="space-y-4">
                  <legend className="text-xs font-medium tracking-wide text-[#73573E]">
                    Personal Details
                  </legend>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <Input
                        label="Full Name"
                        required
                        placeholder="Enter your full name"
                        error={errors.full_name?.message}
                        {...register('full_name')}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label="Age"
                        type="number"
                        min={5}
                        max={120}
                        required
                        placeholder="Years"
                        error={errors.age?.message}
                        {...register('age')}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Select
                        label="Gender (optional)"
                        placeholder="Prefer not to say"
                        options={[
                          { label: 'Female', value: 'Female' },
                          { label: 'Male', value: 'Male' },
                          { label: 'Non-binary', value: 'Non-binary' },
                        ]}
                        error={errors.gender?.message}
                        {...register('gender')}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Phone Number"
                      type="tel"
                      required
                      placeholder="Enter phone number"
                      error={errors.phone_number?.message}
                      {...register('phone_number')}
                    />
                    <Input
                      label="Email Address (optional)"
                      type="email"
                      placeholder="Enter your email address"
                      error={errors.email?.message}
                      {...register('email')}
                    />
                  </div>
                </fieldset>

                {/* Section 2: Emergency Contact */}
                <fieldset className="space-y-4 border-t border-[#EAE4D7] pt-6">
                  <legend className="text-xs font-medium tracking-wide text-[#73573E]">
                    Emergency Contact
                  </legend>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Emergency Contact Name"
                      required
                      placeholder="Full name of contact person"
                      error={errors.emergency_contact_name?.message}
                      {...register('emergency_contact_name')}
                    />
                    <Input
                      label="Emergency Contact Number"
                      type="tel"
                      required
                      placeholder="Enter contact number"
                      error={errors.emergency_contact_phone?.message}
                      {...register('emergency_contact_phone')}
                    />
                  </div>
                </fieldset>

                {/* Section 3: Class Preference */}
                <fieldset className="space-y-4 border-t border-[#EAE4D7] pt-6">
                  <legend className="text-xs font-medium tracking-wide text-[#73573E]">
                    Class Preferences
                  </legend>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium tracking-wide text-[#3A473E]">
                      Preferred Class Type <span className="text-[#8F2D27]">*</span>
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(['Personal Yoga', 'Group Yoga'] as const).map((type) => {
                        const active = selectedClassType === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() =>
                              setValue('preferred_class_type', type, { shouldValidate: true })
                            }
                            className={`rounded-sm border p-4 text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-[#1B3B2B] bg-[#EBF0EB] text-[#163324]'
                                : 'border-[#D8D0C0] bg-[#FDFCF9] text-[#4F5D53] hover:border-[#1B3B2B]'
                            }`}
                          >
                            <p className="font-serif text-base font-medium text-[#163324]">
                              {type}
                            </p>
                            <p className="mt-1 text-xs text-[#5D6B61]">
                              {type === 'Personal Yoga'
                                ? 'One-to-one guidance with flexible scheduling.'
                                : 'Structured batch learning in a supportive group.'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                    {errors.preferred_class_type && (
                      <p role="alert" className="text-xs text-[#8F2D27]">
                        {errors.preferred_class_type.message}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Select
                      label="Preferred Class Timing"
                      required
                      placeholder="Choose preferred timing"
                      options={[
                        { label: 'Morning (6:00 AM – 8:00 AM)', value: 'Morning (6:00 AM – 8:00 AM)' },
                        { label: 'Mid Morning (8:00 AM – 10:00 AM)', value: 'Mid Morning (8:00 AM – 10:00 AM)' },
                        { label: 'Late Morning (10:00 AM – 12:00 PM)', value: 'Late Morning (10:00 AM – 12:00 PM)' },
                        { label: 'Evening (5:00 PM – 8:00 PM)', value: 'Evening (5:00 PM – 8:00 PM)' },
                        { label: 'Flexible / Discuss with instructor', value: 'Flexible / Discuss with instructor' },
                      ]}
                      error={errors.preferred_class_timing?.message}
                      {...register('preferred_class_timing')}
                    />
                    <Select
                      label="Previous Yoga Experience"
                      required
                      placeholder="Select experience level"
                      options={[
                        { label: 'Complete Beginner', value: 'Complete Beginner' },
                        { label: 'Some Experience (Occasional practice)', value: 'Some Experience (Occasional practice)' },
                        { label: 'Regular Practitioner (6+ months)', value: 'Regular Practitioner (6+ months)' },
                        { label: 'Returning After a Break', value: 'Returning After a Break' },
                      ]}
                      error={errors.previous_experience?.message}
                      {...register('previous_experience')}
                    />
                  </div>
                </fieldset>

                {/* Section 4: Wellness Goals & Notes */}
                <fieldset className="space-y-4 border-t border-[#EAE4D7] pt-6">
                  <legend className="text-xs font-medium tracking-wide text-[#73573E]">
                    Wellness Notes
                  </legend>
                  <Textarea
                    label="Fitness or wellness goals (optional)"
                    rows={3}
                    placeholder="Flexibility, posture, stamina, calm breathing, general wellness..."
                    error={errors.wellness_goals?.message}
                    {...register('wellness_goals')}
                  />
                  <Textarea
                    label="Additional Information (optional)"
                    rows={3}
                    placeholder="Any health considerations, injuries, or questions for Babita Roy..."
                    error={errors.additional_information?.message}
                    {...register('additional_information')}
                  />
                </fieldset>

                <div className="pt-2">
                  <Button
                    type="submit"
                    size="lg"
                    loading={submitting}
                    className="w-full sm:w-auto"
                  >
                    {submitting ? 'Submitting Application...' : 'Submit Application'}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
