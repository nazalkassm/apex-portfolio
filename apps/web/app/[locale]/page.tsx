import { Button } from '@apex-portfolio/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';

export default function Home() {
  const t = useTranslations();

  return (
    <main className="flex min-h-screen flex-col p-24">
      <div className="absolute top-4 right-4">
        <LanguageSwitcher />
      </div>
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-4xl font-bold mb-8">
            {t('landing.hero.title')}
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            {t('landing.hero.subtitle')}
          </p>
          <div className="flex gap-4 justify-center">
            <Link href="/wizard">
              <Button variant="primary" size="lg">
                {t('common.getStarted')}
              </Button>
            </Link>
            <Button variant="outline" size="lg">
              {t('common.learnMore')}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
