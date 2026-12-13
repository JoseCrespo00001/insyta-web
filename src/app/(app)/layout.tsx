import { BootstrapGate } from "@/components/layout/bootstrap-gate";
import { TopNav } from "@/components/layout/top-nav";
import styles from "./workspace.module.css";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${styles.workspace} flex min-h-screen flex-col lg:h-dvh lg:min-h-0 lg:flex-row lg:overflow-hidden`}
    >
      <BootstrapGate />
      <TopNav />
      <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 px-4 py-6 md:px-6 lg:flex lg:min-h-0 lg:flex-col lg:overflow-y-auto lg:px-5 lg:py-5">
        {children}
      </main>
    </div>
  );
}
