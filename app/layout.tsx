import type { Metadata, Viewport } from 'next';
import { Urbanist } from 'next/font/google';
import '../styles/globals.css';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { ThemeProvider } from '@/components/ThemeProvider';
import { CyberToastProvider } from '@/components/CyberToast';
import { GlobalGridBackdrop } from '@/components/ui/GlobalGridBackdrop';

const urbanist = Urbanist({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-urbanist',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#050907',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL('https://www.nexoraedu.co.in'),
  title: {
    default: 'Nexora | Adaptive Educational Intelligence (AEI) Platform',
    template: '%s | Nexora'
  },
  description: 'Adaptive Educational Intelligence (AEI) across Nexora Personal and Nexora Campus — career pathfinding, eligibility intelligence, Skills Zone, and document vault.',
  keywords: [
    'Nexora',
    'Powered By AEI',
    'AEI',
    'Adaptive Educational Intelligence',
    'Nexora Personal',
    'Nexora Campus',
    'Career Pathfinder',
    'Engineering Colleges',
    'Student Document Vault',
    'AI Career Counselor'
  ],
  authors: [
    { name: 'Nexora Team', url: 'https://www.nexoraedu.co.in' }
  ],
  creator: 'Nexora Team',
  publisher: 'Nexora Education Technologies',
  manifest: '/manifest.webmanifest',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: 'https://www.nexoraedu.co.in',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
      { url: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon-512x512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.png', sizes: '640x640', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      { url: '/logo.png', sizes: '512x512', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'Nexora | Adaptive Educational Intelligence (AEI)',
    description: 'Nexora Personal & Nexora Campus powered by Adaptive Educational Intelligence (AEI).',
    url: 'https://www.nexoraedu.co.in',
    siteName: 'Nexora',
    images: [
      {
        url: '/nexora_logo.jpg',
        width: 1200,
        height: 630,
        alt: 'Nexora - Adaptive Educational Intelligence Platform',
      },
    ],
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Nexora | Adaptive Educational Intelligence (AEI)',
    description: 'Nexora Personal & Nexora Campus powered by Adaptive Educational Intelligence.',
    images: ['/nexora_logo.jpg'],
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': 'https://www.nexoraedu.co.in/#website',
      url: 'https://www.nexoraedu.co.in',
      name: 'Nexora',
      alternateName: ['NexoraEdu', 'Nexora AEI', 'Nexora Education Technologies'],
      description: 'Adaptive Educational Intelligence Platform for Nexora Personal & Nexora Campus',
      publisher: {
        '@id': 'https://www.nexoraedu.co.in/#organization'
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: 'https://www.nexoraedu.co.in/colleges?search={search_term_string}',
        'query-input': 'required name=search_term_string'
      },
      inLanguage: 'en-IN'
    },
    {
      '@type': 'EducationalOrganization',
      '@id': 'https://www.nexoraedu.co.in/#organization',
      name: 'Nexora',
      alternateName: ['NexoraEdu', 'Nexora Education Technologies', 'NEXORAEDU.CO.IN'],
      url: 'https://www.nexoraedu.co.in',
      logo: {
        '@type': 'ImageObject',
        url: 'https://www.nexoraedu.co.in/logo.png',
        width: '512',
        height: '512'
      },
      image: 'https://www.nexoraedu.co.in/nexora_logo.jpg',
      email: 'nexoraofficial1207@gmail.com',
      description: 'Adaptive Educational Intelligence Platform connecting learners and campuses.',
      knowsAbout: [
        'Adaptive Educational Intelligence',
        'Career Pathfinder',
        'Engineering Colleges',
        'Polytechnic Lateral Entry',
        'Student Document Vault',
        'AI Career Guidance'
      ]
    }
  ]
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className={`${urbanist.variable} bg-forest-950 text-foreground min-h-dvh relative flex flex-col font-sans selection:bg-cloud selection:text-forest-950`}>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[1000] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-cloud focus:text-forest-950 focus:font-bold focus:text-xs"
        >
          Skip to main content
        </a>

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <ThemeProvider>
          <CyberToastProvider>
            {/* Subtle Pitch Black Forest Canopy Grid Backdrop on Command Screens */}
            <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
              <GlobalGridBackdrop />
            </div>

            <Navbar />

            <main id="main-content" className="flex-1 relative z-10">
              {children}
            </main>

            <Footer />
          </CyberToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
