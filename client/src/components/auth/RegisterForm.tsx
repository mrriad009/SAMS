import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import axios from 'axios';
import { authApi } from '@/services/endpoints';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select-field';
import { CSE_DEPARTMENT, DEPARTMENTS, SECTIONS } from '@/config/academic';
import { Field, PasswordInput, pillButton, fieldClass } from '@/components/auth/fields';

const currentYear = new Date().getFullYear();
const batchYears = Array.from({ length: 8 }, (_, i) => currentYear - i);

const schema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().min(5, 'Password must be at least 5 characters'),
  studentId: z.string().min(1, 'Student ID is required'),
  department: z.string().min(1, 'Department is required'),
  section: z.string().min(1, 'Section is required'),
  batchYear: z.number().int().min(currentYear - 10).max(currentYear + 1),
  phone: z.string().optional(),
});

type FormData = z.infer<typeof schema>;

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (error.response?.data as { message?: string })?.message || 'Registration failed';
  }
  return 'Registration failed';
}

export function RegisterForm() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { department: CSE_DEPARTMENT, section: '', batchYear: currentYear - 4 },
  });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await authApi.registerStudent({
        name: data.name,
        email: data.email,
        password: data.password,
        studentId: data.studentId.trim(),
        department: data.department,
        section: data.section,
        batchYear: data.batchYear,
        phone: data.phone?.trim() || undefined,
      });
      toast.success('Account created. Please sign in.');
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      <Field label="Full name" htmlFor="name" error={errors.name?.message} className="sm:col-span-2">
        <Input id="name" placeholder="Your full name" className={fieldClass} {...register('name')} />
      </Field>
      <Field label="Student ID" htmlFor="studentId" error={errors.studentId?.message}>
        <Input id="studentId" placeholder="11220321018" className={`${fieldClass} font-mono`} {...register('studentId')} />
      </Field>
      <Field label="Phone (optional)" htmlFor="phone">
        <Input id="phone" placeholder="01xxxxxxxxx" className={fieldClass} {...register('phone')} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message} className="sm:col-span-2">
        <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" className={fieldClass} {...register('email')} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message} className="sm:col-span-2">
        <PasswordInput id="password" autoComplete="new-password" placeholder="At least 5 characters" {...register('password')} />
      </Field>
      <Field label="Department" error={errors.department?.message}>
        <SelectField className={fieldClass} {...register('department')}>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </SelectField>
      </Field>
      <Field label="Section" error={errors.section?.message}>
        <SelectField className={fieldClass} {...register('section')}>
          <option value="" disabled>Select section</option>
          {SECTIONS.map((s) => (
            <option key={s} value={s}>Section {s}</option>
          ))}
        </SelectField>
      </Field>
      <Field label="Batch year" error={errors.batchYear?.message} className="sm:col-span-2">
        <SelectField className={fieldClass} {...register('batchYear', { valueAsNumber: true })}>
          {batchYears.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </SelectField>
      </Field>
      <Button type="submit" className={`${pillButton} mt-2 sm:col-span-2`} disabled={loading}>
        {loading ? 'Creating account...' : 'Sign up'}
      </Button>
    </form>
  );
}
