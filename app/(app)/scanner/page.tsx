import { ClipboardList, ScanLine } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { NewInventoryButton } from "@/components/inventory/NewInventoryButton";
import { IconBadge } from "@/components/ui/icon-badge";
import { ListRow, RowChevron } from "@/components/ui/list-row";
import { Notice } from "@/components/ui/notice";

/** A leitura de código acontece dentro de um inventário: a câmera só abre depois de iniciá-lo. */
export default function ScannerPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Inventário" backHref="/" />
      <Notice icon={ScanLine} tone="inset">
        <p>
          Inicie um inventário para ler os equipamentos. A câmera só abre depois de começar a leitura, e cada
          código lido entra na lista do inventário.
        </p>
      </Notice>
      <NewInventoryButton className="w-full" />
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
