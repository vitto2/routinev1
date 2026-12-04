"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { connectBank } from "@/lib/actions/bank";
import { bankItemSchema } from "@/lib/validation/bank";
import { settle } from "@/components/bank/settle";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

/** Campo para colar o ID da conexão. A checagem no Pluggy e a primeira sincronização acontecem no servidor. */
export function ConnectBankForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = bankItemSchema.safeParse({ itemId: value });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira o ID.");
      return;
    }
    setError(null);
    const itemId = parsed.data.itemId;
    startTransition(async () => {
      const result = await settle(() => connectBank({ itemId }));
      if (!result.ok) {
        toast.error(result.message);
      } else {
        toast.success(result.message);
        setValue("");
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field
        id="bank-item-id"
        label="ID da conexão"
        required
        error={error ?? undefined}
        hint="Formato de 36 caracteres com traços, como 00000000-0000-0000-0000-000000000000. Copie inteiro."
      >
        {(props) => (
          <Input
            {...props}
            autoComplete="off"
            spellCheck={false}
            placeholder="00000000-0000-0000-0000-000000000000"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Conectando..." : "Conectar conta"}
      </Button>
    </form>
  );
}
