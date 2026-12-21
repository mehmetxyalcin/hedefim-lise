import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin-auth";
import { AdminPage } from "@/components/admin/ui/AdminPage";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { PrivateSchoolForm } from "@/components/admin/private-schools/PrivateSchoolForm";
import { savePrivateSchool } from "../actions";

export const metadata: Metadata = {
  title: "Yeni özel okul | Yönetim",
  robots: { index: false, follow: false },
};

export default async function AdminNewPrivateSchoolPage() {
  await requireAdmin();
  return (
    <AdminPage width="form">
      <PageHeader
        trail={[{ label: "Özel okullar", href: "/admin/ozel-okullar" }]}
        title="Yeni özel okul"
        description="Bilgiler okulun kendi beyanıdır; sitede her yerde “Tanıtım” etiketiyle görünür."
      />
      <PrivateSchoolForm school={null} internalNote="" action={savePrivateSchool} />
    </AdminPage>
  );
}
