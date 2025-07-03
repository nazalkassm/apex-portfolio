import { Button } from '@apex-portfolio/ui';
import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-8">
          Welcome to Apex Portfolio
        </h1>
        <p className="text-xl text-gray-600 mb-8">
          Create your AI-powered portfolio in minutes
        </p>
        <div className="flex gap-4 justify-center">
          <Link href="/wizard">
            <Button variant="primary" size="lg">
              Get Started
            </Button>
          </Link>
          <Button variant="outline" size="lg">
            Learn More
          </Button>
        </div>
      </div>
    </main>
  );
}
