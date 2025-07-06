import { redirect } from 'next/navigation';

interface PageProps {
  params: {
    locale: string;
  };
  searchParams: {
    job_id?: string;
  };
}

export default function WizardResultsPage({ params, searchParams }: PageProps) {
  const { locale = 'en' } = params;
  const jobId = searchParams.job_id;

  if (!jobId) {
    redirect(`/${locale}/wizard`);
  }

  // Redirect directly to the portfolio page
  redirect(`/${locale}/portfolio/${jobId}`);
}