import { notFound } from "next/navigation";
import DepartmentCalculator from "@/app/DepartmentCalculator";
import { DEPARTMENTS } from "@/lib/departments";

export const instant = false;

export function generateStaticParams() {
  return DEPARTMENTS.map((department) => ({
    departmentSlug: department.slug,
  }));
}

export default async function DepartmentPage({
  params,
}: {
  params: Promise<{ departmentSlug: string }>;
}) {
  const { departmentSlug } = await params;
  const department = DEPARTMENTS.find(
    (item) => item.slug === departmentSlug
  );
  if (!department) notFound();

  return (
    <DepartmentCalculator initialDepartmentSlug={department.slug} />
  );
}
