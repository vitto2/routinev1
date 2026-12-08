import { ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ReadCodePanel } from "@/components/scanner/ReadCodePanel";
import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow, RowChevron } from "@/components/ui/list-row";

export default function ScannerPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Ler código" backHref="/" />
      <ReadCodePanel />
      <ListRow
        href="/inventarios"
        leading={<IconBadge icon={ClipboardList} />}
        title="Inventários"
        subtitle="Os inventários feitos, com os códigos lidos em cada um"
        trailing={<RowChevron />}
      />
    </div>
  );
}
