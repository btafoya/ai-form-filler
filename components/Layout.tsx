import React, { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Head from 'next/head';

interface LayoutProps {
  children: ReactNode;
  title?: string;
}

const Layout: React.FC<LayoutProps> = ({ children, title = 'AI Form Filler' }) => {
  const router = useRouter();

  const navigation = [
    { name: 'Dashboard', href: '/', icon: 'ri-dashboard-line' },
    { name: 'Search Shelters', href: '/shelters', icon: 'ri-search-line' },
    { name: 'Fill Form', href: '/fill', icon: 'ri-file-edit-line' },
    { name: 'Batch Process', href: '/batch', icon: 'ri-stack-line' },
    { name: 'Google Sheets', href: '/sheets', icon: 'ri-table-line' },
    { name: 'Cache', href: '/cache', icon: 'ri-database-line' },
    { name: 'Settings', href: '/settings', icon: 'ri-settings-3-line' },
  ];

  const isActive = (href: string) => {
    return router.pathname === href;
  };

  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content="AI-driven form filler with animal shelter discovery" />
        <link href="https://cdn.jsdelivr.net/npm/remixicon@4.0.0/fonts/remixicon.css" rel="stylesheet" />
      </Head>

      <div className="h-screen flex">
        {/* Sidebar Navigation */}
        <nav className="w-64 bg-gray-900 text-white flex-shrink-0 flex flex-col">
          <div className="p-4">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <i className="ri-robot-line text-blue-400"></i>
              AI Form Filler
            </h1>
            <p className="text-gray-400 text-sm mt-1">Admin Dashboard</p>
          </div>

          <div className="mt-8 flex-1">
            <ul className="space-y-1">
              {navigation.map((item) => (
                <li key={item.name}>
                  <Link
                    href={item.href}
                    className={`block px-4 py-3 transition-colors flex items-center gap-3 ${
                      isActive(item.href)
                        ? 'bg-gray-800 text-white'
                        : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                    }`}
                  >
                    <i className={item.icon}></i>
                    <span>{item.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 border-t border-gray-800">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span className="text-sm text-gray-400">System Online</span>
            </div>
          </div>
        </nav>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </>
  );
};

export default Layout;