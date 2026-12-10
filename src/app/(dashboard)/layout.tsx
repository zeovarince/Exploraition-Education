import Link from "next/link";
import Navbar from "@/components/layout/Navbar";
import DashboardAuthGuard from "@/components/auth/DashboardAuthGuard";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f4] print:bg-white print:min-h-0">
      <Navbar />
      <main className="flex-1 flex flex-col pt-[48px] print:pt-0 print:m-0 print:p-0">
        <DashboardAuthGuard>{children}</DashboardAuthGuard>
      </main>
      <footer className="border-t border-[#e2dbd0] bg-[#faf8f4] px-4 py-2.5 text-[11px] text-[#7c776e] print:hidden sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>&copy; {new Date().getFullYear()} Modulin</span>
          <div className="flex items-center gap-4">
            <Link href="/tentang" className="hover:text-[#1a1917] transition-colors">
              Panduan
            </Link>
            <Link href="/kebijakan-privasi" className="hover:text-[#1a1917] transition-colors">
              Kebijakan Privasi
            </Link>
            <Link href="/syarat-ketentuan" className="hover:text-[#1a1917] transition-colors">
              Syarat &amp; Ketentuan
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
