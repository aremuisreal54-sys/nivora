import { AcademicsTabs } from "@/components/academics/academics-tabs";

export default function AcademicsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <AcademicsTabs />
      {children}
    </div>
  );
}
