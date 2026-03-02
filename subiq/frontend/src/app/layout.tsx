import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SubIQ — Subcontractor Performance Intelligence",
  description:
    "The FICO score for construction subcontractors. Search, compare, and evaluate subcontractor risk before you bid.",
  keywords: [
    "subcontractor",
    "construction",
    "performance",
    "score",
    "OSHA",
    "safety",
    "general contractor",
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {/* Navigation */}
        <nav className="bg-navy-800 text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              <a href="/" className="flex items-center gap-2">
                <div className="w-8 h-8 bg-teal-500 rounded-lg flex items-center justify-center font-bold text-sm">
                  SQ
                </div>
                <span className="text-xl font-bold">
                  Sub<span className="text-teal-400">IQ</span>
                </span>
              </a>
              <div className="flex items-center gap-6">
                <a
                  href="/search"
                  className="text-gray-300 hover:text-white transition-colors text-sm font-medium"
                >
                  Search
                </a>
                <a
                  href="#"
                  className="text-gray-300 hover:text-white transition-colors text-sm font-medium"
                >
                  Pricing
                </a>
                <a
                  href="#"
                  className="bg-teal-500 hover:bg-teal-600 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
                >
                  Sign Up Free
                </a>
              </div>
            </div>
          </div>
        </nav>

        {/* Main content */}
        <main>{children}</main>

        {/* Footer */}
        <footer className="bg-navy-800 text-gray-400 py-12 mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-6 h-6 bg-teal-500 rounded flex items-center justify-center font-bold text-xs text-white">
                    SQ
                  </div>
                  <span className="text-white font-bold">SubIQ</span>
                </div>
                <p className="text-sm">
                  The performance intelligence platform for construction
                  subcontractors. Data-driven decisions, not gut feelings.
                </p>
              </div>
              <div>
                <h4 className="text-white font-semibold mb-3 text-sm">
                  Data Sources
                </h4>
                <ul className="space-y-2 text-sm">
                  <li>OSHA Inspection Records</li>
                  <li>State Licensing Boards</li>
                  <li>Public Court Records</li>
                  <li>Building Permits</li>
                </ul>
              </div>
              <div>
                <h4 className="text-white font-semibold mb-3 text-sm">
                  Company
                </h4>
                <ul className="space-y-2 text-sm">
                  <li>
                    <a href="#" className="hover:text-white transition-colors">
                      About
                    </a>
                  </li>
                  <li>
                    <a href="#" className="hover:text-white transition-colors">
                      API Docs
                    </a>
                  </li>
                  <li>
                    <a href="#" className="hover:text-white transition-colors">
                      Privacy Policy
                    </a>
                  </li>
                  <li>
                    <a href="#" className="hover:text-white transition-colors">
                      Terms of Service
                    </a>
                  </li>
                </ul>
              </div>
            </div>
            <div className="border-t border-gray-700 mt-8 pt-8 text-sm text-center">
              &copy; {new Date().getFullYear()} SubIQ. All rights reserved.
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
