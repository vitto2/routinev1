import { PageHeader } from "@/components/layout/PageHeader";
import { BarcodeScanner } from "@/components/scanner/BarcodeScanner";

export default function ScannerPage() {
  return (
    <div>
      <PageHeader title="Ler código" backHref="/" />
      <BarcodeScanner />
    </div>
  );
}
